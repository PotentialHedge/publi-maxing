//! What a proof must show before we trust it, and what we take from it.
//!
//! The browser (prover) reveals everything it sent to velospot except the
//! `AuthenticationToken` header values, and everything it received. We check that the
//! requests are exactly the read-only calls we allow, parse the responses, and keep only
//! the user id and the rides. Pure functions, so they are unit-tested without a session.

use std::ops::Range;

use serde::Serialize;
use serde_json::Value;

pub const HOST: &str = "velospot.info";
pub const BASE: &str = "/customer/public/api/pbvsng";
const TOKEN_HEADER: &[u8] = b"authenticationtoken: ";
/// Velospot tokens are 40 characters; anything much longer is hiding something else.
const MAX_HIDDEN: usize = 128;
pub const MAX_PAGE: u32 = 100;
pub const MAX_PAGES: usize = 5;

#[derive(Debug, PartialEq)]
pub enum Reject {
    /// The proof is malformed or asks for something we don't allow.
    Bad(&'static str),
    /// PubliBike refused the token: the browser should forget it.
    Expired,
    /// PubliBike answered something we don't understand (or an error).
    Upstream(u16),
}

#[derive(Debug, Serialize, PartialEq)]
pub struct Page {
    pub offset: u32,
    pub limit: u32,
    pub rides: Vec<Value>,
}

#[derive(Debug, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Proven {
    pub pb_user_id: String,
    pub pages: Vec<Page>,
}

#[derive(Debug, PartialEq)]
enum Call {
    UserDetails,
    History { offset: u32, limit: u32 },
}

/// Checks the revealed transcript and extracts the user id and ride pages.
///
/// `sent`/`recv` are the transcript bytes with hidden bytes zeroed; `*_authed` are the
/// byte ranges that were revealed (and so are authentic).
pub fn check(
    sent: &[u8],
    sent_authed: &[Range<usize>],
    recv: &[u8],
    recv_authed: &[Range<usize>],
) -> Result<Proven, Reject> {
    // Everything PubliBike sent must be revealed.
    if holes(recv.len(), recv_authed).next().is_some() {
        return Err(Reject::Bad("response not fully revealed"));
    }
    let sent = fill_token_holes(sent, sent_authed)?;
    let calls = parse_requests(&sent)?;
    let responses = parse_responses(recv)?;
    if responses.len() != calls.len() {
        return Err(Reject::Bad("requests and responses don't match"));
    }

    let mut pb_user_id = None;
    let mut pages = Vec::new();
    for (call, (status, body)) in calls.iter().zip(responses) {
        match status {
            200 => {}
            401 | 403 => return Err(Reject::Expired),
            s => return Err(Reject::Upstream(s)),
        }
        let json: Value =
            serde_json::from_slice(&body).map_err(|_| Reject::Bad("response is not JSON"))?;
        match *call {
            Call::UserDetails => {
                let id = match json.get("id") {
                    Some(Value::String(s)) if !s.is_empty() && s.len() <= 64 => s.clone(),
                    Some(Value::Number(n)) => n.to_string(),
                    _ => return Err(Reject::Bad("no user id")),
                };
                pb_user_id = Some(id);
            }
            Call::History { offset, limit } => {
                let Value::Array(rides) = json else {
                    return Err(Reject::Bad("ride history is not a list"));
                };
                if rides.len() > limit as usize {
                    return Err(Reject::Bad("ride page too long"));
                }
                pages.push(Page {
                    offset,
                    limit,
                    rides,
                });
            }
        }
    }
    Ok(Proven {
        pb_user_id: pb_user_id.ok_or(Reject::Bad("no user id"))?,
        pages,
    })
}

/// The unrevealed ranges of `0..len`.
fn holes(len: usize, authed: &[Range<usize>]) -> impl Iterator<Item = Range<usize>> + '_ {
    let mut at = 0;
    let mut i = 0;
    std::iter::from_fn(move || {
        while at < len {
            if let Some(r) = authed.get(i).filter(|r| r.start <= at) {
                at = at.max(r.end);
                i += 1;
                continue;
            }
            let end = authed.get(i).map_or(len, |r| r.start.min(len));
            let hole = at..end;
            at = end;
            return Some(hole);
        }
        None
    })
}

/// Every hidden byte must be inside an `AuthenticationToken` header value. Hidden bytes
/// are replaced by `x` so the requests parse.
fn fill_token_holes(sent: &[u8], authed: &[Range<usize>]) -> Result<Vec<u8>, Reject> {
    let mut out = sent.to_vec();
    for h in holes(sent.len(), authed).collect::<Vec<_>>() {
        let before = &sent[..h.start];
        let after = &sent[h.end..];
        let is_token = before.len() >= TOKEN_HEADER.len() + 2
            && before[before.len() - TOKEN_HEADER.len()..].eq_ignore_ascii_case(TOKEN_HEADER)
            && before[..before.len() - TOKEN_HEADER.len()].ends_with(b"\r\n")
            && after.starts_with(b"\r\n")
            && h.len() <= MAX_HIDDEN;
        if !is_token {
            return Err(Reject::Bad("hidden bytes outside the token header"));
        }
        out[h].fill(b'x');
    }
    Ok(out)
}

fn parse_requests(mut sent: &[u8]) -> Result<Vec<Call>, Reject> {
    let mut calls = Vec::new();
    while !sent.is_empty() {
        let mut headers = [httparse::EMPTY_HEADER; 16];
        let mut req = httparse::Request::new(&mut headers);
        let n = match req.parse(sent) {
            Ok(httparse::Status::Complete(n)) => n,
            _ => return Err(Reject::Bad("unparsable request")),
        };
        if req.method != Some("GET") {
            return Err(Reject::Bad("only GET is allowed"));
        }
        let mut host = false;
        let mut token = false;
        for h in req.headers.iter() {
            let name = h.name.to_ascii_lowercase();
            match name.as_str() {
                "host" => host = h.value == HOST.as_bytes(),
                "authenticationtoken" => token = true,
                "content-length" if h.value != b"0" => return Err(Reject::Bad("request body")),
                "transfer-encoding" => return Err(Reject::Bad("request body")),
                _ => {}
            }
        }
        if !host || !token {
            return Err(Reject::Bad("missing host or token"));
        }
        let call = parse_path(req.path.unwrap_or_default())?;
        // getUserDetails first (it names the account), then only ride pages.
        match (calls.is_empty(), &call) {
            (true, Call::UserDetails) | (false, Call::History { .. }) => {}
            _ => return Err(Reject::Bad("unexpected request order")),
        }
        calls.push(call);
        sent = &sent[n..];
    }
    if calls.len() < 2 || calls.len() > 1 + MAX_PAGES {
        return Err(Reject::Bad("wrong number of requests"));
    }
    Ok(calls)
}

fn parse_path(path: &str) -> Result<Call, Reject> {
    let rest = path
        .strip_prefix(BASE)
        .ok_or(Reject::Bad("path not allowed"))?;
    if rest == "/getUserDetails" {
        return Ok(Call::UserDetails);
    }
    let q = rest
        .strip_prefix("/getUserRideHistory?paginationOffset=")
        .ok_or(Reject::Bad("path not allowed"))?;
    let (offset, limit) = q
        .split_once("&paginationLimit=")
        .ok_or(Reject::Bad("path not allowed"))?;
    let num = |s: &str| {
        (!s.is_empty() && s.len() <= 7 && s.bytes().all(|b| b.is_ascii_digit()))
            .then(|| s.parse::<u32>().ok())
            .flatten()
            .ok_or(Reject::Bad("bad page"))
    };
    let (offset, limit) = (num(offset)?, num(limit)?);
    if limit == 0 || limit > MAX_PAGE {
        return Err(Reject::Bad("bad page size"));
    }
    Ok(Call::History { offset, limit })
}

/// Splits the received bytes into `(status, body)` responses, decoding chunked bodies.
fn parse_responses(mut recv: &[u8]) -> Result<Vec<(u16, Vec<u8>)>, Reject> {
    let mut out = Vec::new();
    while !recv.is_empty() {
        let mut headers = [httparse::EMPTY_HEADER; 64];
        let mut res = httparse::Response::new(&mut headers);
        let n = match res.parse(recv) {
            Ok(httparse::Status::Complete(n)) => n,
            _ => return Err(Reject::Bad("unparsable response")),
        };
        let status = res.code.unwrap_or(0);
        let mut length = None;
        let mut chunked = false;
        for h in res.headers.iter() {
            if h.name.eq_ignore_ascii_case("content-length") {
                let v = std::str::from_utf8(h.value)
                    .ok()
                    .and_then(|v| v.trim().parse::<usize>().ok());
                length = Some(v.ok_or(Reject::Bad("bad content-length"))?);
            } else if h.name.eq_ignore_ascii_case("transfer-encoding") {
                chunked = h.value.eq_ignore_ascii_case(b"chunked");
            } else if h.name.eq_ignore_ascii_case("content-encoding")
                && !h.value.eq_ignore_ascii_case(b"identity")
            {
                return Err(Reject::Bad("compressed response"));
            }
        }
        let rest = &recv[n..];
        let (body, used) = if chunked {
            dechunk(rest)?
        } else if let Some(len) = length {
            if rest.len() < len {
                return Err(Reject::Bad("short response"));
            }
            (rest[..len].to_vec(), len)
        } else {
            // No length: the body runs to the end of the connection.
            (rest.to_vec(), rest.len())
        };
        out.push((status, body));
        recv = &rest[used..];
    }
    Ok(out)
}

/// Decodes a chunked body; returns it and how many bytes it took.
fn dechunk(mut b: &[u8]) -> Result<(Vec<u8>, usize), Reject> {
    let start = b.len();
    let mut body = Vec::new();
    loop {
        let line_end = find(b, b"\r\n").ok_or(Reject::Bad("bad chunk"))?;
        let size_str = std::str::from_utf8(&b[..line_end]).map_err(|_| Reject::Bad("bad chunk"))?;
        let size_hex = size_str.split(';').next().unwrap_or("").trim();
        let size = usize::from_str_radix(size_hex, 16).map_err(|_| Reject::Bad("bad chunk"))?;
        b = &b[line_end + 2..];
        if size == 0 {
            // Optional trailers, then an empty line.
            loop {
                let e = find(b, b"\r\n").ok_or(Reject::Bad("bad chunk"))?;
                b = &b[e + 2..];
                if e == 0 {
                    return Ok((body, start - b.len()));
                }
            }
        }
        if b.len() < size + 2 || &b[size..size + 2] != b"\r\n" {
            return Err(Reject::Bad("bad chunk"));
        }
        body.extend_from_slice(&b[..size]);
        b = &b[size + 2..];
    }
}

fn find(hay: &[u8], needle: &[u8]) -> Option<usize> {
    hay.windows(needle.len()).position(|w| w == needle)
}

#[cfg(test)]
mod tests {
    use super::*;

    const TOKEN: &str = "0123456789abcdef0123456789abcdef01234567";

    fn req(path: &str, last: bool) -> String {
        format!(
            "GET {BASE}{path} HTTP/1.1\r\nhost: velospot.info\r\naccept: application/json\r\nauthenticationtoken: {TOKEN}\r\nconnection: {}\r\n\r\n",
            if last { "close" } else { "keep-alive" }
        )
    }

    /// The transcript as the verifier gets it: token bytes zeroed and not authed.
    fn hide_tokens(sent: &str) -> (Vec<u8>, Vec<Range<usize>>) {
        let mut b = sent.as_bytes().to_vec();
        let mut authed = Vec::new();
        let mut at = 0;
        for (i, _) in sent.match_indices(TOKEN) {
            authed.push(at..i);
            b[i..i + TOKEN.len()].fill(0);
            at = i + TOKEN.len();
        }
        authed.push(at..b.len());
        (b, authed)
    }

    fn ok(body: &str) -> String {
        format!(
            "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\n\r\n{body}",
            body.len()
        )
    }

    fn chunked(body: &str) -> String {
        let (a, b) = body.split_at(body.len() / 2);
        format!(
            "HTTP/1.1 200 OK\r\nTransfer-Encoding: chunked\r\n\r\n{:x}\r\n{a}\r\n{:x}\r\n{b}\r\n0\r\n\r\n",
            a.len(),
            b.len()
        )
    }

    fn sent_two() -> String {
        req("/getUserDetails", false)
            + &req(
                "/getUserRideHistory?paginationOffset=0&paginationLimit=100",
                true,
            )
    }

    fn all(len: usize) -> Vec<Range<usize>> {
        vec![0..len]
    }

    #[test]
    fn extracts_the_id_and_the_rides() {
        let (sent, sa) = hide_tokens(&sent_two());
        let recv = ok(r#"{"firstName":"Anna","id":4711,"subscriptionList":[{"id":9}]}"#)
            + &chunked(r#"[{"id":"r1"},{"id":"r2"}]"#);
        let p = check(&sent, &sa, recv.as_bytes(), &all(recv.len())).unwrap();
        assert_eq!(p.pb_user_id, "4711", "the top-level id, not a nested one");
        assert_eq!(p.pages.len(), 1);
        assert_eq!(
            (p.pages[0].offset, p.pages[0].limit, p.pages[0].rides.len()),
            (0, 100, 2)
        );
    }

    #[test]
    fn string_ids() {
        let (sent, sa) = hide_tokens(&sent_two());
        let recv = ok(r#"{"id":"abc-1"}"#) + &ok("[]");
        assert_eq!(
            check(&sent, &sa, recv.as_bytes(), &all(recv.len()))
                .unwrap()
                .pb_user_id,
            "abc-1"
        );
    }

    #[test]
    fn rejects_hidden_bytes_outside_the_token() {
        let s = sent_two();
        let (mut sent, mut sa) = hide_tokens(&s);
        // Also hide the path of the second request.
        let i = s.find("getUserRideHistory").unwrap();
        sent[i..i + 5].fill(0);
        sa = sa
            .into_iter()
            .flat_map(|r| {
                if r.contains(&i) {
                    vec![r.start..i, i + 5..r.end]
                } else {
                    vec![r]
                }
            })
            .collect();
        let recv = ok(r#"{"id":1}"#) + &ok("[]");
        assert_eq!(
            check(&sent, &sa, recv.as_bytes(), &all(recv.len())),
            Err(Reject::Bad("hidden bytes outside the token header"))
        );
    }

    #[test]
    fn rejects_a_partly_hidden_response() {
        let (sent, sa) = hide_tokens(&sent_two());
        let recv = ok(r#"{"id":1}"#) + &ok("[]");
        let authed = vec![0..10, 12..recv.len()];
        assert_eq!(
            check(&sent, &sa, recv.as_bytes(), &authed),
            Err(Reject::Bad("response not fully revealed"))
        );
    }

    #[test]
    fn rejects_other_calls_and_methods() {
        for bad in [
            req("/rentBike", false)
                + &req(
                    "/getUserRideHistory?paginationOffset=0&paginationLimit=10",
                    true,
                ),
            req("/getUserDetails", false)
                + &req(
                    "/getUserRideHistory?paginationOffset=0&paginationLimit=500",
                    true,
                ),
            req("/getUserDetails", false)
                + &req(
                    "/getUserRideHistory?paginationOffset=0&paginationLimit=10&x=1",
                    true,
                ),
            req("/getUserDetails", true),
            req(
                "/getUserRideHistory?paginationOffset=0&paginationLimit=10",
                false,
            ) + &req("/getUserDetails", true),
            req("/getUserDetails", false).replace("GET", "POST")
                + &req(
                    "/getUserRideHistory?paginationOffset=0&paginationLimit=10",
                    true,
                ),
            req("/getUserDetails", false).replace("velospot.info", "evil.example")
                + &req(
                    "/getUserRideHistory?paginationOffset=0&paginationLimit=10",
                    true,
                ),
        ] {
            let (sent, sa) = hide_tokens(&bad);
            let recv = ok(r#"{"id":1}"#) + &ok("[]");
            assert!(
                matches!(
                    check(&sent, &sa, recv.as_bytes(), &all(recv.len())),
                    Err(Reject::Bad(_))
                ),
                "should reject:\n{bad}"
            );
        }
    }

    #[test]
    fn rejects_an_extra_hidden_response() {
        // A hidden request smuggled into the token would show up as an extra response.
        let (sent, sa) = hide_tokens(&sent_two());
        let recv = ok(r#"{"id":1}"#) + &ok("[]") + &ok("{}");
        assert_eq!(
            check(&sent, &sa, recv.as_bytes(), &all(recv.len())),
            Err(Reject::Bad("requests and responses don't match"))
        );
    }

    #[test]
    fn expired_token() {
        let (sent, sa) = hide_tokens(&sent_two());
        let recv =
            "HTTP/1.1 401 Unauthorized\r\nContent-Length: 2\r\n\r\n{}".to_string() + &ok("[]");
        assert_eq!(
            check(&sent, &sa, recv.as_bytes(), &all(recv.len())),
            Err(Reject::Expired)
        );
    }

    #[test]
    fn holes_are_the_complement() {
        assert_eq!(
            holes(10, &[0..2, 4..6]).collect::<Vec<_>>(),
            vec![2..4, 6..10]
        );
        assert_eq!(holes(4, &[0..4]).count(), 0);
        assert_eq!(holes(3, &[]).collect::<Vec<_>>(), vec![0..3]);
    }
}
