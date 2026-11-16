//! Native tests for tabir-cf against a mock host.

use std::cell::RefCell;
use std::collections::HashMap;

use serde_json::{json, Value};
use tabir_cf::fungsi::{cf_baca, cf_purge_url};
use tabir_cf::hos::{Hos, Kaedah, Permintaan, Respons};
use tabir_cf::ralat::Ralat;
use tabir_cf::sahkan::path_class;

// Synthetic values only. The token is long enough to trip the scrubber.
const TID: &str = "0a1b2c3d";
const TOKEN: &str = "SYNTHETIC-not-a-real-token-0123456789abcdef";
const PURGE_TOKEN: &str = "SYNTHETIC-purge-token-not-real-9876543210";
const ZONE: &str = "0123456789abcdef0123456789abcdef";
const OTHER_ZONE: &str = "fedcba9876543210fedcba9876543210";

struct Mock {
    kv: HashMap<(String, Vec<u8>), Vec<u8>>,
    reply: Result<Respons, String>,
    sent: RefCell<Vec<Permintaan>>,
    logs: RefCell<Vec<String>>,
}

impl Mock {
    fn new() -> Self {
        let mut kv = HashMap::new();
        let secrets = format!("z:{TID}:secrets");
        kv.insert(
            (secrets.clone(), b"cf_utama".to_vec()),
            TOKEN.as_bytes().to_vec(),
        );
        kv.insert(
            (secrets, b"cf_purge_utama".to_vec()),
            PURGE_TOKEN.as_bytes().to_vec(),
        );
        kv.insert(
            (format!("z:{TID}:dasar"), b"purge_zon".to_vec()),
            json!({ ZONE: "example.test" }).to_string().into_bytes(),
        );
        Mock {
            kv,
            reply: Ok(ok_body(json!([{ "id": ZONE, "name": "example.test" }]))),
            sent: RefCell::new(Vec::new()),
            logs: RefCell::new(Vec::new()),
        }
    }

    fn sent(&self) -> Vec<Permintaan> {
        self.sent.borrow().clone()
    }
}

fn ok_body(result: Value) -> Respons {
    Respons {
        kod: 200,
        badan: json!({
            "result": result,
            "result_info": { "page": 1, "per_page": 20, "count": 1, "total_count": 1 },
            "success": true,
            "errors": [],
            "messages": [],
            "extra": "dropped"
        })
        .to_string()
        .into_bytes(),
    }
}

impl Hos for Mock {
    fn tenant_hex(&self) -> String {
        TID.to_string()
    }
    fn kv_get(&self, map: &str, key: &[u8]) -> Result<Option<Vec<u8>>, String> {
        Ok(self.kv.get(&(map.to_string(), key.to_vec())).cloned())
    }
    fn http(&self, req: &Permintaan) -> Result<Respons, String> {
        self.sent.borrow_mut().push(req.clone());
        self.reply.clone()
    }
    fn log(&self, line: &str) {
        self.logs.borrow_mut().push(line.to_string());
    }
}

fn baca(m: &Mock, input: Value) -> Result<Value, Ralat> {
    let bytes = input.to_string().into_bytes();
    cf_baca(m, Some(&bytes)).map(|out| serde_json::from_slice(&out).unwrap())
}

fn purge(m: &Mock, input: Value) -> Result<Value, Ralat> {
    let bytes = input.to_string().into_bytes();
    cf_purge_url(m, Some(&bytes)).map(|out| serde_json::from_slice(&out).unwrap())
}

fn assert_no_secret(m: &Mock, extra: &str) {
    let mut seen = m.logs.borrow().join("\n");
    seen.push_str(extra);
    assert!(!seen.contains(TOKEN), "token leaked: {seen}");
    assert!(!seen.contains(PURGE_TOKEN), "purge token leaked: {seen}");
}

#[test]
fn reads_zones_with_bearer_token_and_audit_labels() {
    let m = Mock::new();
    let out = baca(&m, json!({ "akaun": "utama", "laluan": "zones", "query": { "per_page": 50 }, "peranan": "pengawal" })).unwrap();
    let sent = m.sent();
    assert_eq!(sent.len(), 1);
    assert_eq!(sent[0].kaedah, Kaedah::Get);
    assert_eq!(
        sent[0].url,
        "https://api.cloudflare.com/client/v4/zones?per_page=50"
    );
    assert!(sent[0]
        .headers
        .contains(&("Authorization".into(), format!("Bearer {TOKEN}"))));
    assert_eq!(out["success"], json!(true));
    assert_eq!(out["result_info"]["count"], json!(1));
    assert!(out.get("messages").is_none() && out.get("extra").is_none());
    assert_eq!(
        out["custom"],
        json!({ "ejen_peranan": "pengawal", "fungsi": "cf-baca", "kelas_laluan": "zones", "akaun": "utama" })
    );
    assert_no_secret(&m, &out.to_string());
}

#[test]
fn accepts_every_allow_listed_path() {
    let cases = [
        (format!("zones/{ZONE}"), "zones/{id}"),
        (
            format!("zones/{ZONE}/dns_records"),
            "zones/{id}/dns_records",
        ),
        (format!("zones/{ZONE}/settings"), "zones/{id}/settings"),
        (
            format!("zones/{ZONE}/settings/min_tls_version"),
            "zones/{id}/settings/{nama}",
        ),
    ];
    for (laluan, class) in cases {
        let m = Mock::new();
        let out = baca(&m, json!({ "akaun": "utama", "laluan": laluan })).unwrap();
        assert_eq!(out["custom"]["kelas_laluan"], json!(class));
        assert_eq!(out["custom"]["ejen_peranan"], json!("unspecified"));
        assert_eq!(
            m.sent()[0].url,
            format!("https://api.cloudflare.com/client/v4/{laluan}")
        );
    }
}

#[test]
fn query_keys_are_ordered_and_limited() {
    let m = Mock::new();
    baca(
        &m,
        json!({ "akaun": "utama", "laluan": format!("zones/{ZONE}/dns_records"),
                "query": { "type": "CNAME", "name": "www.example.test", "page": "2", "per_page": 100 } }),
    )
    .unwrap();
    assert!(m.sent()[0]
        .url
        .ends_with("/dns_records?page=2&per_page=100&name=www.example.test&type=CNAME"));
}

#[test]
fn rejects_paths_outside_the_allow_list_without_calling_out() {
    let bad = [
        String::new(),
        "zones/".into(),
        "/zones".into(),
        "accounts".into(),
        "user/tokens/verify".into(),
        format!("zones/{ZONE}/dns_records/{ZONE}"),
        format!("zones/{ZONE}/purge_cache"),
        format!("zones/{ZONE}/../accounts"),
        format!("zones/{}", ZONE.to_uppercase()),
        format!("zones/{}", &ZONE[..31]),
        format!("zones/{ZONE}/settings/Min-TLS"),
        format!("zones/{ZONE}/settings/a/b"),
        format!("zones/{ZONE}?x=1"),
        format!("zones/{ZONE}/firewall"),
        format!("zones/{ZONE}/rulesets"),
        format!("zones/{ZONE}/dns_records/export"),
        format!("zones/{ZONE}/settings/min_tls_version/y"),
    ];
    for laluan in bad {
        let m = Mock::new();
        let err = baca(&m, json!({ "akaun": "utama", "laluan": laluan })).unwrap_err();
        assert_eq!(err, Ralat::PathNotAllowed, "{laluan}");
        assert!(m.sent().is_empty());
    }
}

/// PRD §4.2 allows exactly five path shapes. Any new arm in `path_class`
/// must come with a change here, or one of these assertions turns red.
#[test]
fn allow_list_is_exactly_the_five_documented_shapes() {
    let allowed = [
        ("zones".to_string(), "zones"),
        (format!("zones/{ZONE}"), "zones/{id}"),
        (
            format!("zones/{ZONE}/dns_records"),
            "zones/{id}/dns_records",
        ),
        (format!("zones/{ZONE}/settings"), "zones/{id}/settings"),
        (
            format!("zones/{ZONE}/settings/min_tls_version"),
            "zones/{id}/settings/{nama}",
        ),
    ];
    for (laluan, class) in &allowed {
        assert_eq!(path_class(laluan), Ok(*class), "{laluan}");
    }

    // Common Cloudflare API segments under a zone, and top-level resources.
    let segments = [
        "firewall",
        "rulesets",
        "analytics",
        "workers",
        "access",
        "ssl",
        "page_rules",
        "custom_hostnames",
        "purge_cache",
        "filters",
        "rate_limits",
        "load_balancers",
        "spectrum",
        "logpush",
        "logs",
        "healthchecks",
        "certificates",
        "custom_certificates",
        "origin_tls_client_auth",
        "argo",
        "cache",
        "email",
        "pagerules",
        "subscription",
        "available_plans",
        "activation_check",
        "keyless_certificates",
        "waiting_rooms",
        "web3",
        "hold",
        "snippets",
        "zaraz",
        "dnssec",
        "api_gateway",
        "bot_management",
        "content-upload-scan",
        "page_shield",
        "secondary_dns",
        "url_normalization",
    ];
    let mut rejected = Vec::new();
    for seg in segments {
        rejected.push(format!("zones/{ZONE}/{seg}"));
        rejected.push(format!("zones/{ZONE}/{seg}/x"));
        rejected.push(format!("zones/{ZONE}/settings/{seg}/x"));
        rejected.push(format!("zones/{ZONE}/dns_records/{seg}"));
        rejected.push(format!("zones/{seg}"));
        rejected.push(seg.to_string());
        rejected.push(format!("accounts/{ZONE}/{seg}"));
    }
    for laluan in &rejected {
        assert_eq!(path_class(laluan), Err(Ralat::PathNotAllowed), "{laluan}");
    }
}

#[test]
fn rejects_bad_queries() {
    let bad = [
        json!({ "per_page": 101 }),
        json!({ "per_page": 0 }),
        json!({ "page": -1 }),
        json!({ "page": "1&x=2" }),
        json!({ "name": "a b" }),
        json!({ "name": "x&per_page=500" }),
        json!({ "type": "a" }),
        json!({ "content": "1.2.3.4" }),
        json!({ "match": "any" }),
    ];
    for query in bad {
        let m = Mock::new();
        let err = baca(
            &m,
            json!({ "akaun": "utama", "laluan": "zones", "query": query }),
        )
        .unwrap_err();
        assert_eq!(err.code(), "query_not_allowed", "{query}");
        assert!(m.sent().is_empty());
    }
}

#[test]
fn input_errors_are_named() {
    let m = Mock::new();
    assert_eq!(cf_baca(&m, None).unwrap_err(), Ralat::MissingInput);
    assert_eq!(
        cf_baca(&m, Some(b"not json")).unwrap_err().code(),
        "bad_input"
    );
    let unknown = baca(
        &m,
        json!({ "akaun": "utama", "laluan": "zones", "kaedah": "DELETE" }),
    )
    .unwrap_err();
    assert_eq!(unknown.code(), "bad_input");
    assert_eq!(
        baca(&m, json!({ "akaun": "Utama!", "laluan": "zones" })).unwrap_err(),
        Ralat::BadAccount
    );
    assert_eq!(
        baca(&m, json!({ "akaun": "lain", "laluan": "zones" })).unwrap_err(),
        Ralat::AccountNotSealed
    );
    assert_eq!(
        baca(
            &m,
            json!({ "akaun": "utama", "laluan": "zones", "peranan": "x y" })
        )
        .unwrap_err(),
        Ralat::BadRole
    );
    assert!(m.sent().is_empty());
    assert_eq!(Ralat::AccountNotSealed.to_string(), "account_not_sealed");
    assert_eq!(
        Ralat::UrlNotAllowed(3).to_string(),
        "url_not_allowed: url[3]"
    );
}

#[test]
fn read_token_is_not_the_purge_token() {
    let mut m = Mock::new();
    m.kv.retain(|(_, k), _| k != b"cf_utama");
    assert_eq!(
        baca(&m, json!({ "akaun": "utama", "laluan": "zones" })).unwrap_err(),
        Ralat::AccountNotSealed
    );
}

#[test]
fn upstream_failures_never_carry_secrets_or_bodies() {
    let mut m = Mock::new();
    m.reply = Err(format!("connect failed with header Bearer {TOKEN}"));
    let err = baca(&m, json!({ "akaun": "utama", "laluan": "zones" })).unwrap_err();
    assert_eq!(err, Ralat::Upstream);
    assert_no_secret(&m, &err.to_string());

    let mut m = Mock::new();
    m.reply = Ok(Respons {
        kod: 502,
        badan: format!("<html>{TOKEN}</html>").into_bytes(),
    });
    let err = baca(&m, json!({ "akaun": "utama", "laluan": "zones" })).unwrap_err();
    assert_eq!(err.to_string(), "upstream_not_json: HTTP 502");
    assert_no_secret(&m, &err.to_string());
}

#[test]
fn cloudflare_errors_pass_through_and_echoed_tokens_are_redacted() {
    let mut m = Mock::new();
    m.reply = Ok(Respons {
        kod: 403,
        badan: json!({ "success": false, "errors": [{ "code": 9109, "message": format!("bad {TOKEN}") }], "result": null })
            .to_string()
            .into_bytes(),
    });
    let out = baca(&m, json!({ "akaun": "utama", "laluan": "zones" })).unwrap();
    assert_eq!(out["success"], json!(false));
    assert_eq!(out["errors"][0]["code"], json!(9109));
    assert!(out.to_string().contains("[redacted]"));
    assert_no_secret(&m, &out.to_string());
}

#[test]
fn purges_urls_inside_the_listed_zone() {
    let m = Mock::new();
    let urls = [
        "https://example.test/app.css",
        "https://cdn.example.test/a.js?v=1",
        "https://EXAMPLE.test",
    ];
    let out = purge(
        &m,
        json!({ "akaun": "utama", "zon_id": ZONE, "url": urls, "peranan": "deploy" }),
    )
    .unwrap();
    let sent = m.sent();
    assert_eq!(sent[0].kaedah, Kaedah::Post);
    assert_eq!(
        sent[0].url,
        format!("https://api.cloudflare.com/client/v4/zones/{ZONE}/purge_cache")
    );
    assert!(sent[0]
        .headers
        .contains(&("Authorization".into(), format!("Bearer {PURGE_TOKEN}"))));
    let body: Value = serde_json::from_slice(sent[0].badan.as_ref().unwrap()).unwrap();
    assert_eq!(body, json!({ "files": urls }));
    assert_eq!(out["custom"]["fungsi"], json!("cf-purge-url"));
    assert_eq!(out["custom"]["bilangan_url"], json!("3"));
    assert!(out.get("result_info").is_none());
    assert_no_secret(&m, &out.to_string());
}

#[test]
fn purge_rejects_zones_and_urls_outside_policy() {
    let ok = "https://example.test/a.css";
    let cases = [
        (
            json!({ "akaun": "utama", "zon_id": OTHER_ZONE, "url": [ok] }),
            "zone_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": "nothex", "url": [ok] }),
            "bad_zone_id",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": [] }),
            "url_count",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": vec![ok; 31] }),
            "url_count",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["http://example.test/a.css"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": [ok, "https://example.test.evil.test/"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://notexample.test/"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://user@example.test/"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://example.test:8443/"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://example.test/a b"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https:///a"] }),
            "url_not_allowed",
        ),
        (
            json!({ "akaun": "lain", "zon_id": ZONE, "url": [ok] }),
            "account_not_sealed",
        ),
    ];
    for (input, code) in cases {
        let m = Mock::new();
        let err = purge(&m, input.clone()).unwrap_err();
        assert_eq!(err.code(), code, "{input}");
        assert!(m.sent().is_empty(), "{input}");
    }
}

#[test]
fn purge_needs_a_well_formed_policy() {
    for policy in [
        b"not json".to_vec(),
        json!({ ZONE: "" }).to_string().into_bytes(),
        json!({ ZONE: "*.test" }).to_string().into_bytes(),
    ] {
        let mut m = Mock::new();
        m.kv.insert((format!("z:{TID}:dasar"), b"purge_zon".to_vec()), policy);
        let err = purge(
            &m,
            json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://example.test/"] }),
        )
        .unwrap_err();
        assert_eq!(err, Ralat::PolicyUnavailable);
    }
    let mut m = Mock::new();
    m.kv.retain(|(map, _), _| !map.ends_with(":dasar"));
    let err = purge(
        &m,
        json!({ "akaun": "utama", "zon_id": ZONE, "url": ["https://example.test/"] }),
    )
    .unwrap_err();
    assert_eq!(err, Ralat::ZoneNotAllowed);
}

#[test]
fn logs_carry_status_only() {
    let m = Mock::new();
    baca(
        &m,
        json!({ "akaun": "utama", "laluan": format!("zones/{ZONE}/dns_records") }),
    )
    .unwrap();
    let logs = m.logs.borrow().clone();
    assert_eq!(
        logs,
        vec!["cf-baca zones/{id}/dns_records account=utama status=200".to_string()]
    );
}
