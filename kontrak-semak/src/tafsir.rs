//! What the DNS data means: SPF (RFC 7208), DMARC (RFC 7489), CAA (RFC 8659).

use crate::nama::is_host;

/// The text of a TXT record. The JSON form keeps the quotes and splits long
/// text into several quoted strings, which join without a space.
pub fn txt(data: &str) -> String {
    if !data.starts_with('"') {
        return data.to_string();
    }
    let mut out = String::with_capacity(data.len());
    let mut inside = false;
    let mut chars = data.chars();
    while let Some(c) = chars.next() {
        match c {
            '"' => inside = !inside,
            '\\' if inside => out.extend(chars.next()),
            _ if inside => out.push(c),
            _ => {}
        }
    }
    out
}

/// How many records of one kind a name has. More than one is an error in both
/// SPF and DMARC: receivers then act as if there were none, or fail the check.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Rekod<T> {
    None,
    One(T),
    Many,
}

fn single<T>(mut found: Vec<T>) -> Rekod<T> {
    match found.len() {
        0 => Rekod::None,
        1 => found.pop().map_or(Rekod::None, Rekod::One),
        _ => Rekod::Many,
    }
}

/// What SPF says about senders it does not list.
pub fn spf(records: &[String]) -> Rekod<&'static str> {
    single(
        records
            .iter()
            .filter_map(|r| {
                let lower = txt(r).to_ascii_lowercase();
                let mut terms = lower.split(' ');
                (terms.next() == Some("v=spf1")).then(|| spf_policy(terms))
            })
            .collect(),
    )
}

fn spf_policy<'a>(terms: impl Iterator<Item = &'a str>) -> &'static str {
    let mut redirect = false;
    for t in terms {
        match t {
            "-all" => return "fail",
            "~all" => return "softfail",
            "?all" => return "neutral",
            "all" | "+all" => return "pass",
            _ => redirect |= t.starts_with("redirect="),
        }
    }
    // `redirect` only counts when there is no `all` anywhere (RFC 7208 6.1).
    if redirect {
        "redirect"
    } else {
        "neutral"
    }
}

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Dmarc {
    /// `none`, `quarantine` or `reject`.
    pub policy: &'static str,
    /// Policy for subdomains when it differs (`sp=`).
    pub subdomains: Option<&'static str>,
}

fn dmarc_policy(v: &str) -> Option<&'static str> {
    ["none", "quarantine", "reject"]
        .into_iter()
        .find(|p| v.eq_ignore_ascii_case(p))
}

pub fn dmarc(records: &[String]) -> Rekod<Dmarc> {
    single(
        records
            .iter()
            .filter_map(|r| {
                let text = txt(r);
                let mut tags = text
                    .split(';')
                    .filter_map(|t| t.split_once('='))
                    .map(|(k, v)| (k.trim(), v.trim()));
                if tags.next() != Some(("v", "DMARC1")) {
                    return None;
                }
                let tags: Vec<(&str, &str)> = tags.collect();
                let get = |name: &str| {
                    tags.iter()
                        .find(|(k, _)| k.eq_ignore_ascii_case(name))
                        .map(|(_, v)| *v)
                };
                Some(Dmarc {
                    // A missing or unknown `p` asks receivers for nothing.
                    policy: get("p").and_then(dmarc_policy).unwrap_or("none"),
                    subdomains: get("sp").and_then(dmarc_policy),
                })
            })
            .collect(),
    )
}

/// One CAA record as `(tag, value)`. The resolver sends the readable form
/// (`0 issue "ca.example"`) or the raw one (`\# 19 00 05 69 ...`).
fn caa_record(data: &str) -> Option<(String, String)> {
    if let Some(raw) = data.strip_prefix("\\# ") {
        let bytes: Vec<u8> = raw
            .split_whitespace()
            .skip(1)
            .map(|h| u8::from_str_radix(h, 16))
            .collect::<Result<_, _>>()
            .ok()?;
        let len = usize::from(*bytes.get(1)?);
        let tag = bytes.get(2..2 + len)?;
        let value = bytes.get(2 + len..)?;
        return Some((
            String::from_utf8_lossy(tag).to_ascii_lowercase(),
            String::from_utf8_lossy(value).into_owned(),
        ));
    }
    let mut parts = data.splitn(3, ' ');
    parts.next()?.parse::<u8>().ok()?;
    let tag = parts.next()?.to_ascii_lowercase();
    Some((tag, txt(parts.next()?)))
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Caa {
    /// An `issue` record exists, so only the listed authorities may issue.
    pub restricted: bool,
    /// Authorities allowed to issue; empty with `restricted` means none may.
    pub issuers: Vec<String>,
}

pub fn caa(records: &[String]) -> Caa {
    let mut out = Caa::default();
    for (tag, value) in records.iter().filter_map(|r| caa_record(r)) {
        if tag != "issue" {
            continue;
        }
        out.restricted = true;
        let name = value
            .split(';')
            .next()
            .unwrap_or_default()
            .trim()
            .to_ascii_lowercase();
        if is_host(&name) && !out.issuers.contains(&name) {
            out.issuers.push(name);
        }
    }
    out
}

/// Mail servers, best first, and whether the name says it takes no mail
/// (`0 .`, RFC 7505).
pub fn mx(records: &[String]) -> (Vec<String>, bool) {
    let mut rows: Vec<(u16, String)> = records
        .iter()
        .filter_map(|r| {
            let (pref, host) = r.split_once(' ')?;
            Some((pref.parse().ok()?, host.trim().to_ascii_lowercase()))
        })
        .collect();
    let refuses = rows.len() == 1 && rows[0].1 == ".";
    rows.sort();
    let hosts = rows
        .into_iter()
        .map(|(_, h)| h.trim_end_matches('.').to_string())
        .filter(|h| is_host(h))
        .collect();
    (hosts, refuses)
}
