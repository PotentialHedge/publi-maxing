//! Prototype: can the rider's browser prove its velospot ride history to our server
//! without our server ever seeing the PubliBike token?
//!
//! Runs a TLSNotary prover (what would be the browser) and verifier (what would be our
//! server) in one process against the real velospot.info, and reports how long it took
//! and how much traffic went between prover and verifier. Read-only calls only.
//!
//!   cargo run --release -- --mode proxy               # unauthenticated GET /session
//!   cargo run --release -- --path /stations           # a big public response
//!   PB_TOKEN=… cargo run --release -- --mode mpc      # getUserDetails + one history page
//!
//! With a token, the verifier sees the request with the token redacted, only the `id`
//! from getUserDetails, and the ride history in full.

use std::{
    future::IntoFuture,
    ops::Range,
    pin::Pin,
    sync::{
        Arc,
        atomic::{AtomicU64, Ordering},
    },
    task::{Context, Poll},
    time::Instant,
};

use anyhow::{Context as _, Result, anyhow, bail};
use clap::{Parser, ValueEnum};
use http_body_util::{BodyExt, Empty};
use hyper::{Request, body::Bytes};
use hyper_util::rt::TokioIo;
use tokio::io::{AsyncRead, AsyncWrite, DuplexStream, ReadBuf};
use tokio_util::compat::{FuturesAsyncReadCompatExt, TokioAsyncReadCompatExt};

use tlsn::{
    Session, SessionConfig,
    config::{
        prove::ProveConfig,
        prover::ProverConfig,
        tls::TlsClientConfig,
        tls_commit::{mpc::MpcTlsConfig, proxy::ProxyTlsConfig},
        verifier::VerifierConfig,
    },
    connection::{DnsName, ServerName},
    transcript::PartialTranscript,
    verifier::{VerifierCommitStart, VerifierOutput},
    webpki::RootCertStore,
};

const HOST: &str = "velospot.info";
const BASE: &str = "/customer/public/api/pbvsng";

#[derive(Clone, Copy, Debug, ValueEnum)]
enum Mode {
    /// Prover and verifier run the TLS client jointly (2PC). Verifier never touches the socket.
    Mpc,
    /// Verifier relays the TLS traffic to velospot.info; prover proves the plaintext in ZK.
    Proxy,
}

#[derive(Parser, Debug)]
struct Args {
    #[arg(long, value_enum, default_value = "proxy")]
    mode: Mode,
    /// Rides per history page (only with PB_TOKEN).
    #[arg(long, default_value_t = 20)]
    page: u32,
    /// MPC only: most bytes the prover may send.
    #[arg(long, default_value_t = 4096)]
    max_sent: usize,
    /// MPC only: most bytes the prover may receive.
    #[arg(long, default_value_t = 32 * 1024)]
    max_recv: usize,
    /// Session mux stream limit (both sides must agree). Default is the library's 512.
    #[arg(long)]
    streams: Option<usize>,
    /// Without a token: the public path to fetch (under the API base), to test bigger responses.
    #[arg(long, default_value = "/session")]
    path: String,
}

#[tokio::main]
async fn main() -> Result<()> {
    tracing_subscriber::fmt()
        .with_env_filter(tracing_subscriber::EnvFilter::from_default_env())
        .init();
    let args = Args::parse();
    let token = std::env::var("PB_TOKEN").ok().filter(|t| !t.is_empty());

    let paths: Vec<String> = match &token {
        Some(_) => vec![
            format!("{BASE}/getUserDetails"),
            format!(
                "{BASE}/getUserRideHistory?paginationOffset=0&paginationLimit={}",
                args.page
            ),
        ],
        None => vec![format!("{BASE}{}", args.path)],
    };

    let (p, v) = tokio::io::duplex(1 << 23);
    let counter = Counter::default();
    let p = Counted {
        inner: p,
        c: counter.clone(),
    };

    let t0 = Instant::now();
    let (_, transcript) = tokio::try_join!(
        prover(p, &args, token.as_deref(), &paths),
        verifier(v, &args)
    )?;
    let took = t0.elapsed();

    let sent = redacted(&transcript.sent_unsafe(transcript.len_sent())?);
    let recv = redacted(&transcript.received_unsafe(transcript.len_received())?);
    println!("--- what the verifier (our server) saw, sent ---\n{sent}");
    println!("--- received ---\n{}", truncate(&recv, 3000));
    if let Some(n) = count_rides(&recv) {
        println!("--- rides in the revealed history page: {n}");
    }
    println!(
        "\nmode {:?}: {:.1}s, prover→verifier {}, verifier→prover {}",
        args.mode,
        took.as_secs_f64(),
        mb(counter.up.load(Ordering::Relaxed)),
        mb(counter.down.load(Ordering::Relaxed)),
    );
    Ok(())
}

async fn prover<T: AsyncRead + AsyncWrite + Send + Unpin + 'static>(
    socket: T,
    args: &Args,
    token: Option<&str>,
    paths: &[String],
) -> Result<()> {
    let session = Session::new_with_config(socket.compat(), session_config(args)?);
    let (driver, mut handle) = session.split();
    let driver_task = tokio::spawn(driver);

    let tls = TlsClientConfig::builder()
        .server_name(ServerName::Dns(HOST.try_into()?))
        .root_store(RootCertStore::mozilla())
        .build()?;
    let new = handle.new_prover(ProverConfig::builder().build()?)?;

    let mut prover = match args.mode {
        Mode::Mpc => {
            let cfg = MpcTlsConfig::builder()
                .max_sent_data(args.max_sent)
                .max_recv_data(args.max_recv)
                .build()?;
            let tcp = tokio::net::TcpStream::connect((HOST, 443)).await?;
            tcp.set_nodelay(true)?;
            let (conn, prover) = new.commit(cfg).await?.connect(tls, tcp.compat())?;
            let task = tokio::spawn(prover.into_future());
            requests(TokioIo::new(conn.compat()), token, paths).await?;
            task.await??
        }
        Mode::Proxy => {
            let cfg = ProxyTlsConfig::builder()
                .server_name(DnsName::try_from(HOST)?)
                .build()?;
            let (conn, prover) = new.commit(cfg).await?.connect(tls)?;
            let task = tokio::spawn(prover.into_future());
            requests(TokioIo::new(conn.compat()), token, paths).await?;
            task.await??
        }
    };

    let sent = prover.transcript().sent().to_vec();
    let recv = prover.transcript().received().to_vec();
    let mut b = ProveConfig::builder(prover.transcript());
    b.server_identity();
    for r in complement(
        sent.len(),
        token
            .map(|t| find_all(&sent, t.as_bytes()))
            .unwrap_or_default(),
    ) {
        b.reveal_sent(&r)?;
    }
    for r in recv_reveal(&recv, paths) {
        b.reveal_recv(&r)?;
    }
    prover.prove(&b.build()?).await?;
    prover.close().await?;
    handle.close();
    driver_task.await??;
    Ok(())
}

/// Sends the requests one after another on the one TLS connection, so every response is
/// tied to the same token.
async fn requests<I>(io: TokioIo<I>, token: Option<&str>, paths: &[String]) -> Result<()>
where
    TokioIo<I>: hyper::rt::Read + hyper::rt::Write + Send + Unpin + 'static,
{
    let (mut sender, conn) = hyper::client::conn::http1::handshake(io).await?;
    tokio::spawn(conn);
    for (i, path) in paths.iter().enumerate() {
        let mut req = Request::builder()
            .method("GET")
            .uri(path.as_str())
            .header("Host", HOST)
            .header("Accept", "application/json")
            // Plain bytes, so the prover can reveal just parts of the body.
            .header("Accept-Encoding", "identity")
            .header(
                "Connection",
                if i + 1 == paths.len() {
                    "close"
                } else {
                    "keep-alive"
                },
            );
        if let Some(t) = token {
            req = req.header("AuthenticationToken", t);
        }
        let res = sender
            .send_request(req.body(Empty::<Bytes>::new())?)
            .await?;
        let status = res.status();
        res.into_body().collect().await?; // drain, so the next request can go out
        eprintln!("prover: {path} → {status}");
    }
    Ok(())
}

fn session_config(args: &Args) -> Result<SessionConfig> {
    let mut b = SessionConfig::builder();
    if let Some(n) = args.streams {
        b = b.max_num_streams(n);
    }
    Ok(b.build()?)
}

async fn verifier(socket: DuplexStream, args: &Args) -> Result<PartialTranscript> {
    let session = Session::new_with_config(socket.compat(), session_config(args)?);
    let (driver, mut handle) = session.split();
    let driver_task = tokio::spawn(driver);

    let verifier = handle.new_verifier(
        VerifierConfig::builder()
            .root_store(RootCertStore::mozilla())
            .build()?,
    )?;
    let verifier = match verifier.commit().await? {
        VerifierCommitStart::Mpc(v) => {
            let cfg = v.config();
            if cfg.max_sent_data() > 16 * 1024 || cfg.max_recv_data() > 1 << 20 {
                v.reject(Some("too much data")).await?;
                bail!("rejected MPC config");
            }
            v.accept().await?.run().await?
        }
        VerifierCommitStart::Proxy(v) => {
            // Our server is the relay: it only ever connects to velospot.info.
            let tcp = tokio::net::TcpStream::connect((HOST, 443)).await?;
            tcp.set_nodelay(true)?;
            v.accept().await?.run(tcp.compat()).await?
        }
    };

    let verifier = verifier.verify().await?;
    if !verifier.request().server_identity() {
        let v = verifier.reject(Some("reveal the server name")).await?;
        v.close().await?;
        bail!("prover did not reveal the server name");
    }
    let (
        VerifierOutput {
            server_name,
            transcript,
            ..
        },
        verifier,
    ) = verifier.accept().await?;
    verifier.close().await?;
    handle.close();
    driver_task.await??;

    let ServerName::Dns(name) = server_name.context("no server name")?;
    if name.as_str() != HOST {
        bail!("proof is for {}, not {HOST}", name.as_str());
    }
    transcript.ok_or_else(|| anyhow!("no transcript revealed"))
}

/// What the prover reveals of the responses: everything, except getUserDetails, where
/// only the status line, headers and the `"id":…` field are shown.
fn recv_reveal(recv: &[u8], paths: &[String]) -> Vec<Range<usize>> {
    let starts = find_all(recv, b"HTTP/1.1 ")
        .into_iter()
        .map(|r| r.start)
        .collect::<Vec<_>>();
    let mut hide = Vec::new();
    for (i, path) in paths.iter().enumerate() {
        if !path.ends_with("/getUserDetails") {
            continue;
        }
        let (Some(&start), end) = (
            starts.get(i),
            starts.get(i + 1).copied().unwrap_or(recv.len()),
        ) else {
            continue;
        };
        let Some(body) = find_all(&recv[start..end], b"\r\n\r\n")
            .first()
            .map(|r| start + r.end)
        else {
            continue;
        };
        let id = find_id(&recv[body..end]).map(|r| r.start + body..r.end + body);
        match id {
            Some(id) => hide.extend([body..id.start, id.end..end]),
            None => hide.push(body..end),
        }
    }
    complement(recv.len(), hide)
}

/// The span of a top-level `"id":123` or `"id":"abc"` in a JSON body.
fn find_id(body: &[u8]) -> Option<Range<usize>> {
    let key = find_all(body, b"\"id\":").into_iter().next()?;
    let mut end = key.end;
    if body.get(end) == Some(&b'"') {
        end += 1 + body[end + 1..].iter().position(|&b| b == b'"')? + 1;
    } else {
        end += body[end..].iter().position(|b| !b.is_ascii_digit())?;
    }
    Some(key.start..end)
}

fn find_all(hay: &[u8], needle: &[u8]) -> Vec<Range<usize>> {
    if needle.is_empty() {
        return vec![];
    }
    hay.windows(needle.len())
        .enumerate()
        .filter(|(_, w)| *w == needle)
        .map(|(i, _)| i..i + needle.len())
        .collect()
}

/// `0..len` minus the `hide` ranges.
fn complement(len: usize, mut hide: Vec<Range<usize>>) -> Vec<Range<usize>> {
    hide.sort_by_key(|r| r.start);
    let mut out = Vec::new();
    let mut at = 0;
    for h in hide {
        if h.start > at {
            out.push(at..h.start);
        }
        at = at.max(h.end);
    }
    if at < len {
        out.push(at..len);
    }
    out
}

fn redacted(b: &[u8]) -> String {
    String::from_utf8_lossy(b).replace('\0', "█")
}

fn truncate(s: &str, n: usize) -> String {
    if s.chars().count() <= n {
        s.into()
    } else {
        format!(
            "{}… ({} chars)",
            s.chars().take(n).collect::<String>(),
            s.len()
        )
    }
}

/// Counts the rides in the last JSON array of the revealed responses.
fn count_rides(recv: &str) -> Option<usize> {
    let start = recv.rfind("\r\n\r\n[")? + 4;
    let body = &recv[start..];
    let end = body.rfind(']')? + 1;
    serde_json::from_str::<Vec<serde_json::Value>>(&body[..end])
        .ok()
        .map(|v| v.len())
}

fn mb(b: u64) -> String {
    format!("{:.1} MB", b as f64 / 1e6)
}

#[derive(Clone, Default)]
struct Counter {
    up: Arc<AtomicU64>,
    down: Arc<AtomicU64>,
}

/// The prover's end of the prover↔verifier link, counting bytes each way.
struct Counted {
    inner: DuplexStream,
    c: Counter,
}

impl AsyncRead for Counted {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        let before = buf.filled().len();
        let r = Pin::new(&mut self.inner).poll_read(cx, buf);
        let n = buf.filled().len() - before;
        self.c.down.fetch_add(n as u64, Ordering::Relaxed);
        r
    }
}

impl AsyncWrite for Counted {
    fn poll_write(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
        buf: &[u8],
    ) -> Poll<std::io::Result<usize>> {
        let r = Pin::new(&mut self.inner).poll_write(cx, buf);
        if let Poll::Ready(Ok(n)) = r {
            self.c.up.fetch_add(n as u64, Ordering::Relaxed);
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

#[cfg(test)]
mod tests {
    use super::*;

    fn shown(b: &[u8], keep: &[Range<usize>]) -> String {
        let mut out = vec![b'_'; b.len()];
        for r in keep {
            out[r.clone()].copy_from_slice(&b[r.clone()]);
        }
        String::from_utf8(out).unwrap()
    }

    #[test]
    fn hides_everything_but_the_id_from_user_details() {
        let user = "HTTP/1.1 200 OK\r\nContent-Length: 50\r\n\r\n{\"firstName\":\"Anna\",\"id\":4711,\"email\":\"a@b.ch\"}";
        let rides = "HTTP/1.1 200 OK\r\n\r\n[{\"id\":\"r1\"}]";
        let recv = format!("{user}{rides}");
        let paths = vec![
            format!("{BASE}/getUserDetails"),
            format!("{BASE}/getUserRideHistory"),
        ];
        let s = shown(recv.as_bytes(), &recv_reveal(recv.as_bytes(), &paths));
        assert!(s.contains("\"id\":4711"));
        assert!(!s.contains("Anna") && !s.contains("a@b.ch"));
        assert!(s.ends_with(rides), "the ride history is revealed in full");
    }

    #[test]
    fn string_ids_and_missing_ids() {
        assert_eq!(find_id(b"{\"id\":\"ab\",\"x\":1}"), Some(1..10));
        assert_eq!(find_id(b"{\"x\":1}"), None);
    }

    #[test]
    fn hides_every_copy_of_the_token() {
        let sent = b"GET /a\r\nAuthenticationToken: SECRET\r\n\r\nGET /b\r\nAuthenticationToken: SECRET\r\n\r\n";
        let keep = complement(sent.len(), find_all(sent, b"SECRET"));
        assert!(!shown(sent, &keep).contains("SECRET"));
    }
}
