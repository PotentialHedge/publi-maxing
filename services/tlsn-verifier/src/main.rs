//! TLSNotary verifier for publimaxxing's ride sync.
//!
//! The rider's browser opens a WebSocket here and runs a TLSNotary prover in proxy
//! mode: we relay its encrypted TLS connection to velospot.info, then it proves what
//! PubliBike answered, with its `AuthenticationToken` hidden. So we never see the token,
//! and can still trust the rides. We hand the user id and rides to the app over an
//! internal endpoint, and send the app's answer back to the browser on the same socket.
//!
//! Never logs transcripts: they hold the rider's profile.

mod check;

use std::{
    collections::{HashMap, HashSet},
    net::SocketAddr,
    pin::Pin,
    sync::{Arc, Mutex},
    task::{Context, Poll},
    time::{Duration, Instant},
};

use anyhow::{Context as _, Result, anyhow, bail};
use axum::{
    Router,
    extract::{
        ConnectInfo, State, WebSocketUpgrade,
        ws::{Message, WebSocket},
    },
    http::{HeaderMap, StatusCode},
    response::{IntoResponse, Response},
    routing::get,
};
use futures::{SinkExt, StreamExt};
use serde_json::{Value, json};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWrite, AsyncWriteExt, ReadBuf},
    net::TcpStream,
    sync::{Semaphore, mpsc},
};
use tokio_util::compat::TokioAsyncReadCompatExt;
use tracing::{info, warn};

use tlsn::{
    Session,
    config::verifier::VerifierConfig,
    connection::ServerName,
    transcript::{Direction, TranscriptCommitment},
    verifier::{VerifierCommitStart, VerifierOutput},
    webpki::RootCertStore,
};

use check::{HOST, Reject};

/// How long one proof may take, and (a little more) how long a WebSocket may stay open.
const SESSION_TIMEOUT: Duration = Duration::from_secs(180);
const SOCKET_TIMEOUT: Duration = Duration::from_secs(200);
/// Most bytes we relay to velospot (requests) and back (responses) per session.
const MAX_TO_SERVER: u64 = 16 * 1024;
const MAX_FROM_SERVER: u64 = 2 * 1024 * 1024;
/// Proofs per client IP per hour. A first import of a long history takes one proof per
/// 500 rides, and a daily sync one or two.
const PER_IP_PER_HOUR: usize = 60;
const HOUR: Duration = Duration::from_secs(3600);
/// How many IPs we remember for the hourly limit before dropping the oldest.
const MAX_TRACKED_IPS: usize = 20_000;

#[derive(Clone)]
struct AppState {
    allowed_origins: Arc<Vec<String>>,
    app_url: Arc<String>,
    secret: Arc<String>,
    slots: Arc<Semaphore>,
    hits: Arc<Mutex<HashMap<String, Vec<Instant>>>>,
    /// IPs with a proof running right now: one at a time each.
    busy_ips: Arc<Mutex<HashSet<String>>>,
    http: reqwest::Client,
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(
            tracing_subscriber::EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "info,tlsn=warn,mpz=warn,tlsn_verifier=info".into()),
        )
        .init();

    let env = |k: &str| std::env::var(k).with_context(|| format!("{k} is not set"));
    let state = AppState {
        allowed_origins: Arc::new(
            env("ALLOWED_ORIGINS")?
                .split(',')
                .map(|s| s.trim().to_string())
                .collect(),
        ),
        app_url: Arc::new(env("APP_INTERNAL_URL")?.trim_end_matches('/').to_string()),
        secret: Arc::new(env("TLSN_SHARED_SECRET")?),
        slots: Arc::new(Semaphore::new(
            std::env::var("MAX_SESSIONS")
                .ok()
                .and_then(|v| v.parse().ok())
                .unwrap_or(4),
        )),
        hits: Arc::default(),
        busy_ips: Arc::default(),
        http: reqwest::Client::builder()
            .timeout(Duration::from_secs(60))
            .build()?,
    };
    if state.secret.len() < 32 {
        bail!("TLSN_SHARED_SECRET must be at least 32 characters");
    }

    let app = Router::new()
        .route("/tlsn-verifier", get(upgrade))
        .route("/healthz", get(|| async { "ok" }))
        .with_state(state);
    let addr: SocketAddr = std::env::var("LISTEN")
        .unwrap_or_else(|_| "0.0.0.0:7047".into())
        .parse()?;
    info!("listening on {addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(
        listener,
        app.into_make_service_with_connect_info::<SocketAddr>(),
    )
    .await?;
    Ok(())
}

async fn upgrade(
    ws: WebSocketUpgrade,
    headers: HeaderMap,
    ConnectInfo(peer): ConnectInfo<SocketAddr>,
    State(st): State<AppState>,
) -> Response {
    let origin = headers
        .get("origin")
        .and_then(|v| v.to_str().ok())
        .unwrap_or("");
    if !st.allowed_origins.iter().any(|o| o == origin) {
        return (StatusCode::FORBIDDEN, "bad origin").into_response();
    }
    let ip = client_ip(&headers, peer);
    if rate_limited(&st, &ip) {
        return (StatusCode::TOO_MANY_REQUESTS, "too many proofs").into_response();
    }
    let Some(guard) = IpGuard::take(&st, ip) else {
        return (StatusCode::TOO_MANY_REQUESTS, "one proof at a time").into_response();
    };
    ws.max_message_size(4 << 20)
        .on_upgrade(move |socket| async move {
            let _guard = guard;
            // However the session goes, the socket and its tasks are gone after this.
            let _ = tokio::time::timeout(SOCKET_TIMEOUT, serve(socket, st)).await;
        })
}

/// Who is asking, for the limits. In production we run behind Cloudflare and then Traefik
/// (only reachable from Cloudflare), so `CF-Connecting-IP` is the client: Cloudflare sets
/// it and drops a client's own. Without it, the last `X-Forwarded-For` entry is the one
/// our own proxy added; earlier entries are whatever the client sent.
fn client_ip(headers: &HeaderMap, peer: SocketAddr) -> String {
    let header = |k: &str| headers.get(k).and_then(|v| v.to_str().ok());
    header("cf-connecting-ip")
        .or_else(|| header("x-forwarded-for").and_then(|v| v.rsplit(',').next()))
        .map(|v| v.trim().to_string())
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| peer.ip().to_string())
}

fn rate_limited(st: &AppState, ip: &str) -> bool {
    let mut hits = st.hits.lock().unwrap();
    let now = Instant::now();
    if hits.len() >= MAX_TRACKED_IPS && !hits.contains_key(ip) {
        // Forget what is older than an hour; if that frees nothing, the IP seen least
        // recently. Never everyone at once, which would lift every limit.
        hits.retain(|_, v| v.last().is_some_and(|t| now.duration_since(*t) < HOUR));
        if hits.len() >= MAX_TRACKED_IPS {
            let oldest = hits
                .iter()
                .min_by_key(|(_, v)| v.last().copied())
                .map(|(k, _)| k.clone());
            if let Some(k) = oldest {
                hits.remove(&k);
            }
        }
    }
    let v = hits.entry(ip.to_string()).or_default();
    v.retain(|t| now.duration_since(*t) < HOUR);
    if v.len() >= PER_IP_PER_HOUR {
        return true;
    }
    v.push(now);
    false
}

/// Marks an IP as having a proof running, until dropped.
struct IpGuard {
    ip: String,
    set: Arc<Mutex<HashSet<String>>>,
}

impl IpGuard {
    fn take(st: &AppState, ip: String) -> Option<Self> {
        st.busy_ips
            .lock()
            .unwrap()
            .insert(ip.clone())
            .then(|| IpGuard {
                ip,
                set: st.busy_ips.clone(),
            })
    }
}

impl Drop for IpGuard {
    fn drop(&mut self) {
        self.set.lock().unwrap().remove(&self.ip);
    }
}

/// Bridges the WebSocket to the TLSNotary session: binary frames carry the protocol,
/// and one text frame at the end carries our answer.
async fn serve(socket: WebSocket, st: AppState) {
    let (mut sink, mut stream) = socket.split();
    let Ok(_slot) = st.slots.clone().try_acquire_owned() else {
        let _ = sink
            .send(Message::Text(
                json!({"ok": false, "error": "busy"}).to_string().into(),
            ))
            .await;
        let _ = sink.close().await;
        return;
    };

    let (tlsn_io, bridge) = tokio::io::duplex(1 << 20);
    let (mut from_ws, mut to_ws) = tokio::io::split(bridge);
    let (text_tx, mut text_rx) = mpsc::channel::<String>(1);

    let inbound = AbortOnDrop(tokio::spawn(async move {
        while let Some(Ok(msg)) = stream.next().await {
            match msg {
                Message::Binary(b) => {
                    if to_ws.write_all(&b).await.is_err() {
                        break;
                    }
                }
                Message::Close(_) => break,
                _ => {}
            }
        }
        let _ = to_ws.shutdown().await;
    }));
    let mut outbound = AbortOnDrop(tokio::spawn(async move {
        let mut buf = vec![0u8; 64 * 1024];
        loop {
            tokio::select! {
                // Protocol bytes first, so the answer never overtakes them.
                biased;
                n = from_ws.read(&mut buf) => match n {
                    Ok(0) | Err(_) => {
                        // The session side is done writing; only the answer can follow.
                        if let Some(t) = text_rx.recv().await {
                            let _ = sink.send(Message::Text(t.into())).await;
                        }
                        break;
                    }
                    Ok(n) => {
                        if sink.send(Message::Binary(buf[..n].to_vec().into())).await.is_err() {
                            break;
                        }
                    }
                },
                Some(t) = text_rx.recv() => {
                    let _ = sink.send(Message::Text(t.into())).await;
                    break;
                }
            }
        }
        let _ = sink.close().await;
    }));

    let started = Instant::now();
    let answer =
        match tokio::time::timeout(SESSION_TIMEOUT, prove_and_hand_over(tlsn_io, &st)).await {
            Ok(Ok(v)) => v,
            Ok(Err(e)) => {
                warn!("proof failed: {e:#}");
                json!({"ok": false, "error": "failed"})
            }
            Err(_) => json!({"ok": false, "error": "timeout"}),
        };
    info!(
        ok = answer["ok"].as_bool(),
        secs = started.elapsed().as_secs_f32(),
        "session done"
    );
    let _ = text_tx.send(answer.to_string()).await;
    // Hand the answer over; `upgrade`'s SOCKET_TIMEOUT bounds a browser that won't read.
    let _ = (&mut outbound.0).await;
    drop(inbound);
}

/// A spawned task that is cancelled when this is dropped (also when `serve` times out).
struct AbortOnDrop(tokio::task::JoinHandle<()>);

impl Drop for AbortOnDrop {
    fn drop(&mut self) {
        self.0.abort();
    }
}

async fn prove_and_hand_over(io: tokio::io::DuplexStream, st: &AppState) -> Result<Value> {
    let proven = match verify(io).await? {
        Ok(p) => p,
        Err(Reject::Expired) => return Ok(json!({"ok": false, "error": "expired"})),
        Err(Reject::Upstream(s)) => {
            warn!("velospot answered {s}");
            return Ok(json!({"ok": false, "error": "upstream"}));
        }
        Err(Reject::Bad(why)) => {
            warn!("rejected proof: {why}");
            return Ok(json!({"ok": false, "error": "rejected"}));
        }
    };
    let pages = proven.pages.len();
    let res = st
        .http
        .post(format!("{}/api/internal/tlsn", st.app_url))
        .header("x-tlsn-secret", st.secret.as_str())
        .json(&proven)
        .send()
        .await
        .context("app unreachable")?;
    let status = res.status();
    let body: Value = res.json().await.context("app answered non-JSON")?;
    if !status.is_success() {
        bail!("app answered {status}");
    }
    info!(pages, "handed over");
    Ok(json!({"ok": true, "result": body}))
}

/// Runs the verifier side of one proxy-mode session over `io`.
async fn verify(io: tokio::io::DuplexStream) -> Result<Result<check::Proven, Reject>> {
    let session = Session::new(io.compat());
    let (driver, mut handle) = session.split();
    let driver_task = tokio::spawn(driver);

    let verifier = handle.new_verifier(
        VerifierConfig::builder()
            .root_store(RootCertStore::mozilla())
            .build()?,
    )?;
    let verifier = match verifier.commit().await? {
        VerifierCommitStart::Proxy(v) => {
            if v.config().server_name().as_str() != HOST {
                v.reject(Some("only velospot.info")).await?;
                bail!("prover asked for another server");
            }
            // We only ever connect to velospot.info, whatever the prover says.
            let tcp = TcpStream::connect((HOST, 443)).await?;
            tcp.set_nodelay(true)?;
            let tcp = Capped {
                inner: tcp,
                read: 0,
                written: 0,
            };
            v.accept().await?.run(tcp.compat()).await?
        }
        VerifierCommitStart::Mpc(v) => {
            v.reject(Some("proxy mode only")).await?;
            bail!("prover asked for MPC");
        }
    };

    let verifier = verifier.verify().await?;
    if !verifier.request().server_identity() {
        let v = verifier.reject(Some("reveal the server name")).await?;
        v.close().await?;
        bail!("server name not revealed");
    }
    let (
        VerifierOutput {
            server_name,
            transcript,
            transcript_commitments,
            ..
        },
        verifier,
    ) = verifier.accept().await?;
    verifier.close().await?;
    handle.close();
    driver_task.await??;

    let ServerName::Dns(name) = server_name.ok_or_else(|| anyhow!("no server name"))?;
    if name.as_str() != HOST {
        bail!("proof is for another server");
    }
    let t = transcript.ok_or_else(|| anyhow!("nothing revealed"))?;
    let sent = t.sent_unsafe(t.len_sent())?;
    let recv = t.received_unsafe(t.len_received())?;
    let sent_authed: Vec<_> = t.sent_authed().iter().collect();
    let recv_authed: Vec<_> = t.received_authed().iter().collect();
    // Hash commitments to one sent range each (the hidden tokens); anything else is ignored,
    // so a hidden range without one is rejected by the check.
    let sent_hashes: Vec<_> = transcript_commitments
        .into_iter()
        .filter_map(|c| match c {
            TranscriptCommitment::Hash(h) if h.direction == Direction::Sent => {
                let mut ranges = h.idx.iter();
                match (ranges.next(), ranges.next()) {
                    (Some(r), None) => Some((r, h.hash)),
                    _ => None,
                }
            }
            _ => None,
        })
        .collect();
    Ok(check::check(
        &sent,
        &sent_authed,
        &sent_hashes,
        &recv,
        &recv_authed,
    ))
}

/// Our TCP connection to velospot, with a cap on how much we relay each way.
struct Capped {
    inner: TcpStream,
    read: u64,
    written: u64,
}

fn too_much() -> std::io::Error {
    std::io::Error::other("relay limit reached")
}

impl AsyncRead for Capped {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        let before = buf.filled().len();
        let r = Pin::new(&mut self.inner).poll_read(cx, buf);
        self.read += (buf.filled().len() - before) as u64;
        if self.read > MAX_FROM_SERVER {
            return Poll::Ready(Err(too_much()));
        }
        r
    }
}

impl AsyncWrite for Capped {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<std::io::Result<usize>> {
        if self.written + buf.len() as u64 > MAX_TO_SERVER {
            return Poll::Ready(Err(too_much()));
        }
        let r = Pin::new(&mut self.inner).poll_write(cx, buf);
        if let Poll::Ready(Ok(n)) = r {
            self.written += n as u64;
        }
        r
    }
    fn poll_flush(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Pin::new(&mut self.inner).poll_flush(cx)
    }
    fn poll_shutdown(mut self: Pin<&mut Self>, cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
        Pin::new(&mut self.inner).poll_shutdown(cx)
    }
}
