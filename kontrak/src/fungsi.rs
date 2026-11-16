//! The two exported functions, written against the `Hos` trait.

use serde::Deserialize;
use serde_json::{json, Map, Value};

use crate::hos::{map_name, Hos, Kaedah, Permintaan};
use crate::ralat::Ralat;
use crate::sahkan;

const SECRETS_MAP: &str = "secrets";
const POLICY_MAP: &str = "dasar";
const POLICY_KEY: &[u8] = b"purge_zon";
const ROLE_UNSPECIFIED: &str = "unspecified";

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InputBaca {
    pub akaun: String,
    pub laluan: String,
    #[serde(default)]
    pub query: Map<String, Value>,
    #[serde(default)]
    pub peranan: Option<String>,
}

#[derive(Debug, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct InputPurge {
    pub akaun: String,
    pub zon_id: String,
    pub url: Vec<String>,
    #[serde(default)]
    pub peranan: Option<String>,
}

fn parse<'a, T: Deserialize<'a>>(input: Option<&'a [u8]>) -> Result<T, Ralat> {
    let bytes = input.ok_or(Ralat::MissingInput)?;
    // serde's message names the field or position, never echoes a value.
    serde_json::from_slice(bytes).map_err(|e| Ralat::BadInput(e.to_string()))
}

fn role(peranan: Option<&str>) -> Result<String, Ralat> {
    match peranan {
        None => Ok(ROLE_UNSPECIFIED.to_string()),
        Some(r) => sahkan::role(r).map(|()| r.to_string()),
    }
}

/// Read a sealed token. The value never leaves this module except as the
/// Authorization header of the outbound request.
fn token(hos: &dyn Hos, key: &str) -> Result<String, Ralat> {
    let bytes = hos
        .kv_get(&map_name(hos, SECRETS_MAP), key.as_bytes())
        .map_err(|_| Ralat::Store)?
        .ok_or(Ralat::AccountNotSealed)?;
    match String::from_utf8(bytes) {
        Ok(t) if !t.is_empty() => Ok(t),
        _ => Err(Ralat::AccountNotSealed),
    }
}

fn headers(token: &str, with_body: bool) -> Vec<(String, String)> {
    let mut h = vec![
        ("Authorization".to_string(), format!("Bearer {token}")),
        ("Accept".to_string(), "application/json".to_string()),
    ];
    if with_body {
        h.push(("Content-Type".to_string(), "application/json".to_string()));
    }
    h
}

/// Keep only the documented envelope fields of a Cloudflare response.
fn envelope(kod: u16, body: &[u8], fields: &[&str]) -> Result<Map<String, Value>, Ralat> {
    let Ok(Value::Object(obj)) = serde_json::from_slice::<Value>(body) else {
        return Err(Ralat::UpstreamNotJson(kod));
    };
    let mut out = Map::new();
    for f in fields {
        out.insert(
            (*f).to_string(),
            obj.get(*f).cloned().unwrap_or(Value::Null),
        );
    }
    Ok(out)
}

/// Defence in depth: if the token ever shows up in the output, drop it.
fn scrub(out: Vec<u8>, token: &str) -> Vec<u8> {
    let text = String::from_utf8_lossy(&out);
    if token.len() >= 8 && text.contains(token) {
        text.replace(token, "[redacted]").into_bytes()
    } else {
        out
    }
}

pub fn cf_baca(hos: &dyn Hos, input: Option<&[u8]>) -> Result<Vec<u8>, Ralat> {
    let req: InputBaca = parse(input)?;
    sahkan::account(&req.akaun)?;
    let peranan = role(req.peranan.as_deref())?;
    let class = sahkan::path_class(&req.laluan)?;
    let qs = sahkan::query_string(&req.query)?;
    let token = token(hos, &format!("cf_{}", req.akaun))?;

    let resp = hos
        .http(&Permintaan {
            kaedah: Kaedah::Get,
            url: format!("{}/{}{qs}", sahkan::API_BASE, req.laluan),
            headers: headers(&token, false),
            badan: None,
        })
        .map_err(|_| Ralat::Upstream)?;
    hos.log(&format!(
        "cf-baca {class} account={} status={}",
        req.akaun, resp.kod
    ));

    let mut out = envelope(
        resp.kod,
        &resp.badan,
        &["result", "result_info", "success", "errors"],
    )?;
    out.insert(
        "custom".to_string(),
        json!({
            "ejen_peranan": peranan,
            "fungsi": "cf-baca",
            "kelas_laluan": class,
            "akaun": req.akaun,
        }),
    );
    let bytes = serde_json::to_vec(&out).map_err(|e| Ralat::BadInput(e.to_string()))?;
    Ok(scrub(bytes, &token))
}

/// The tenant-written purge policy: `{ "<zone id>": "<zone name>", ... }`.
fn purge_zone_name(hos: &dyn Hos, zon_id: &str) -> Result<String, Ralat> {
    let bytes = hos
        .kv_get(&map_name(hos, POLICY_MAP), POLICY_KEY)
        .map_err(|_| Ralat::Store)?
        .ok_or(Ralat::ZoneNotAllowed)?;
    let Ok(Value::Object(policy)) = serde_json::from_slice::<Value>(&bytes) else {
        return Err(Ralat::PolicyUnavailable);
    };
    let name = policy.get(zon_id).ok_or(Ralat::ZoneNotAllowed)?;
    match name.as_str() {
        Some(n) if sahkan::is_zone_name(n) => Ok(n.to_string()),
        _ => Err(Ralat::PolicyUnavailable),
    }
}

pub fn cf_purge_url(hos: &dyn Hos, input: Option<&[u8]>) -> Result<Vec<u8>, Ralat> {
    let req: InputPurge = parse(input)?;
    sahkan::account(&req.akaun)?;
    let peranan = role(req.peranan.as_deref())?;
    sahkan::zone_id(&req.zon_id)?;
    if req.url.is_empty() || req.url.len() > sahkan::MAX_URLS {
        return Err(Ralat::UrlCount);
    }
    let zone = purge_zone_name(hos, &req.zon_id)?;
    sahkan::purge_urls(&req.url, &zone)?;
    let token = token(hos, &format!("cf_purge_{}", req.akaun))?;

    let body = serde_json::to_vec(&json!({ "files": req.url }))
        .map_err(|e| Ralat::BadInput(e.to_string()))?;
    let resp = hos
        .http(&Permintaan {
            kaedah: Kaedah::Post,
            url: format!("{}/zones/{}/purge_cache", sahkan::API_BASE, req.zon_id),
            headers: headers(&token, true),
            badan: Some(body),
        })
        .map_err(|_| Ralat::Upstream)?;
    hos.log(&format!(
        "cf-purge-url zones/{{id}}/purge_cache account={} urls={} status={}",
        req.akaun,
        req.url.len(),
        resp.kod
    ));

    let mut out = envelope(resp.kod, &resp.badan, &["result", "success", "errors"])?;
    out.insert(
        "custom".to_string(),
        json!({
            "ejen_peranan": peranan,
            "fungsi": "cf-purge-url",
            "kelas_laluan": "zones/{id}/purge_cache",
            "akaun": req.akaun,
            "bilangan_url": req.url.len().to_string(),
        }),
    );
    let bytes = serde_json::to_vec(&out).map_err(|e| Ralat::BadInput(e.to_string()))?;
    Ok(scrub(bytes, &token))
}
