//! Input validation. Pure functions, no host calls.

use crate::ralat::Ralat;

pub const API_BASE: &str = "https://api.cloudflare.com/client/v4";
pub const MAX_PER_PAGE: u32 = 100;
pub const MAX_PAGE: u32 = 10_000;
pub const MAX_URLS: usize = 30;
const MAX_LABEL: usize = 32;
const MAX_URL_LEN: usize = 2048;
const MAX_NAME_LEN: usize = 253;
const MAX_SETTING_LEN: usize = 64;

fn is_label(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= MAX_LABEL
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

/// Account label, e.g. `utama`. It becomes part of the KV key `cf_<akaun>`.
pub fn account(akaun: &str) -> Result<(), Ralat> {
    if is_label(akaun) {
        Ok(())
    } else {
        Err(Ralat::BadAccount)
    }
}

/// Caller-declared role label for the audit entry. The host-stamped `actor`
/// DID on the activity log stays the authoritative identity.
pub fn role(peranan: &str) -> Result<(), Ralat> {
    if is_label(peranan) {
        Ok(())
    } else {
        Err(Ralat::BadRole)
    }
}

/// Cloudflare object id: exactly 32 lowercase hex characters.
pub fn zone_id(id: &str) -> Result<(), Ralat> {
    if id.len() == 32
        && id
            .bytes()
            .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
    {
        Ok(())
    } else {
        Err(Ralat::BadZoneId)
    }
}

fn is_setting_name(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= MAX_SETTING_LEN
        && s.bytes()
            .all(|b| b.is_ascii_lowercase() || b.is_ascii_digit() || b == b'_')
}

/// Match `laluan` against the allow-list and return its class (the template
/// with the variable parts replaced), used as an audit label.
pub fn path_class(laluan: &str) -> Result<&'static str, Ralat> {
    let parts: Vec<&str> = laluan.split('/').collect();
    let class = match parts.as_slice() {
        ["zones"] => "zones",
        ["zones", id] if zone_id(id).is_ok() => "zones/{id}",
        ["zones", id, "dns_records"] if zone_id(id).is_ok() => "zones/{id}/dns_records",
        ["zones", id, "settings"] if zone_id(id).is_ok() => "zones/{id}/settings",
        ["zones", id, "settings", name] if zone_id(id).is_ok() && is_setting_name(name) => {
            "zones/{id}/settings/{nama}"
        }
        _ => return Err(Ralat::PathNotAllowed),
    };
    Ok(class)
}

fn is_dns_name(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= MAX_NAME_LEN
        && s.bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'.' | b'-' | b'_' | b'*'))
}

fn is_record_type(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 10
        && s.bytes()
            .all(|b| b.is_ascii_uppercase() || b.is_ascii_digit())
}

fn number(key: &str, v: &serde_json::Value, max: u32) -> Result<u32, Ralat> {
    let n = match v {
        serde_json::Value::Number(n) => n.as_u64(),
        serde_json::Value::String(s) if !s.is_empty() && s.bytes().all(|b| b.is_ascii_digit()) => {
            s.parse::<u64>().ok()
        }
        _ => None,
    };
    match n {
        Some(n) if n >= 1 && n <= u64::from(max) => Ok(n as u32),
        _ => Err(Ralat::QueryNotAllowed(key.to_string())),
    }
}

fn text<'a>(key: &str, v: &'a serde_json::Value, ok: fn(&str) -> bool) -> Result<&'a str, Ralat> {
    match v.as_str() {
        Some(s) if ok(s) => Ok(s),
        _ => Err(Ralat::QueryNotAllowed(key.to_string())),
    }
}

/// Build the query string from the allowed keys only, in a fixed order. Every
/// accepted value is drawn from a character set that needs no escaping.
pub fn query_string(query: &serde_json::Map<String, serde_json::Value>) -> Result<String, Ralat> {
    let mut page = None;
    let mut per_page = None;
    let mut name = None;
    let mut rtype = None;
    for (key, v) in query {
        match key.as_str() {
            "page" => page = Some(number(key, v, MAX_PAGE)?),
            "per_page" => per_page = Some(number(key, v, MAX_PER_PAGE)?),
            "name" => name = Some(text(key, v, is_dns_name)?),
            "type" => rtype = Some(text(key, v, is_record_type)?),
            _ => return Err(Ralat::QueryNotAllowed(key.clone())),
        }
    }
    let mut pairs = Vec::new();
    if let Some(p) = page {
        pairs.push(format!("page={p}"));
    }
    if let Some(p) = per_page {
        pairs.push(format!("per_page={p}"));
    }
    if let Some(n) = name {
        pairs.push(format!("name={n}"));
    }
    if let Some(t) = rtype {
        pairs.push(format!("type={t}"));
    }
    Ok(if pairs.is_empty() {
        String::new()
    } else {
        format!("?{}", pairs.join("&"))
    })
}

/// Host part of an `https://` URL, lowercased. Rejects user info, ports,
/// whitespace and control characters.
fn https_host(url: &str) -> Option<String> {
    if url.len() > MAX_URL_LEN || url.bytes().any(|b| b <= b' ' || b == 0x7f) {
        return None;
    }
    let rest = url.strip_prefix("https://")?;
    let end = rest.find(['/', '?', '#']).unwrap_or(rest.len());
    let host = &rest[..end];
    if host.is_empty()
        || !host
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || b == b'.' || b == b'-')
    {
        return None;
    }
    Some(host.to_ascii_lowercase())
}

/// Every URL must be https and its host must be the zone name or one of its
/// subdomains.
pub fn purge_urls(urls: &[String], zone_name: &str) -> Result<(), Ralat> {
    if urls.is_empty() || urls.len() > MAX_URLS {
        return Err(Ralat::UrlCount);
    }
    let zone = zone_name.to_ascii_lowercase();
    let suffix = format!(".{zone}");
    for (i, url) in urls.iter().enumerate() {
        let host = https_host(url).ok_or(Ralat::UrlNotAllowed(i))?;
        if host != zone && !host.ends_with(&suffix) {
            return Err(Ralat::UrlNotAllowed(i));
        }
    }
    Ok(())
}

/// A zone name from the tenant's purge policy: at least two DNS labels, no
/// wildcard.
pub fn is_zone_name(s: &str) -> bool {
    s.len() <= MAX_NAME_LEN
        && s.contains('.')
        && s.split('.').all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
}
