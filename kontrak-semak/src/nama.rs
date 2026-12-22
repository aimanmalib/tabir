//! Which names may be looked up. Only public host names in ASCII form; an
//! internationalised name arrives already in punycode.

use crate::ralat::Ralat;

const MAX_NAME: usize = 253;
const MAX_LABEL: usize = 63;
/// Bounds the climb for DMARC and CAA, and with it the GETs of one call.
const MAX_LABELS: usize = 6;

/// Names that never exist in public DNS (RFC 6761, 6762, 7686, 9476) plus the
/// reverse tree: looking them up would only leak a private name.
const NOT_PUBLIC: [&str; 11] = [
    "alt",
    "arpa",
    "corp",
    "home",
    "internal",
    "invalid",
    "lan",
    "local",
    "localhost",
    "onion",
    "test",
];

fn is_label(l: &str) -> bool {
    !l.is_empty()
        && l.len() <= MAX_LABEL
        && !l.starts_with('-')
        && !l.ends_with('-')
        && l.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-')
}

/// Lower-case, without a trailing dot, or `BadDomain`.
pub fn domain(raw: &str) -> Result<String, Ralat> {
    let d = raw.strip_suffix('.').unwrap_or(raw).to_ascii_lowercase();
    let labels: Vec<&str> = d.split('.').collect();
    let top = labels.last().copied().unwrap_or_default();
    let ok = d.len() <= MAX_NAME
        && (2..=MAX_LABELS).contains(&labels.len())
        && labels.iter().all(|l| is_label(l))
        // A top-level domain has no all-digit form, which also refuses IPv4.
        && !top.bytes().all(|b| b.is_ascii_digit())
        && !NOT_PUBLIC.contains(&top);
    if ok {
        Ok(d)
    } else {
        Err(Ralat::BadDomain)
    }
}

/// The name itself, then each parent that still has two labels.
pub fn climb(domain: &str) -> Vec<&str> {
    let mut out = vec![domain];
    let mut rest = domain;
    while let Some((_, parent)) = rest.split_once('.') {
        if !parent.contains('.') {
            break;
        }
        out.push(parent);
        rest = parent;
    }
    out
}

/// A host name as DNS data may carry it, for values passed on to the caller.
pub fn is_host(s: &str) -> bool {
    s.len() <= MAX_NAME
        && s.contains('.')
        && s.split('.').all(|l| {
            !l.is_empty()
                && l.len() <= MAX_LABEL
                && l.bytes()
                    .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'-' || b == b'_')
        })
}
