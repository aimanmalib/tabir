//! Native tests for tabir-semak against a mock DNS service.

use std::cell::RefCell;
use std::collections::HashMap;

use serde_json::{json, Value};
use tabir_semak::dns::DOH_BASE;
use tabir_semak::fungsi::semak_domain;
use tabir_semak::hos::{Hos, Respons};
use tabir_semak::ralat::Ralat;

const DOMAIN: &str = "shop.example.com";

/// Answers by `"<name> <type>"`; anything not listed is an empty NOERROR.
#[derive(Default)]
struct Mock {
    replies: HashMap<String, Result<Respons, String>>,
    sent: RefCell<Vec<String>>,
    logs: RefCell<Vec<String>>,
}

fn dns(status: u64, ad: bool, rows: &[(u64, &str)]) -> Result<Respons, String> {
    let answer: Vec<Value> = rows
        .iter()
        .map(|(t, d)| json!({ "name": "x", "type": t, "TTL": 60, "data": d }))
        .collect();
    let body = json!({ "Status": status, "AD": ad, "Answer": answer });
    Ok(Respons {
        kod: 200,
        badan: body.to_string().into_bytes(),
    })
}

impl Mock {
    fn with(mut self, question: &str, reply: Result<Respons, String>) -> Self {
        self.replies.insert(question.to_string(), reply);
        self
    }
    fn rows(self, question: &str, rows: &[(u64, &str)]) -> Self {
        self.with(question, dns(0, false, rows))
    }
}

impl Hos for Mock {
    fn get(&self, url: &str) -> Result<Respons, String> {
        self.sent.borrow_mut().push(url.to_string());
        let q = url.strip_prefix(&format!("{DOH_BASE}?name=")).unwrap();
        let key = q.replace("&type=", " ");
        self.replies
            .get(&key)
            .cloned()
            .unwrap_or_else(|| dns(0, false, &[]))
    }
    fn log(&self, line: &str) {
        self.logs.borrow_mut().push(line.to_string());
    }
}

fn run(m: &Mock, input: Value) -> Result<Value, Ralat> {
    let bytes = input.to_string().into_bytes();
    semak_domain(m, Some(&bytes)).map(|out| serde_json::from_slice(&out).unwrap())
}

fn check(m: &Mock) -> Value {
    run(m, json!({ "domain": DOMAIN, "sumber": "awam" })).unwrap()
}

#[test]
fn reads_every_part_and_labels_the_call() {
    let m = Mock::default()
        .with(
            "shop.example.com A",
            dns(0, true, &[(1, "192.0.2.7"), (1, "not an address")]),
        )
        .rows("shop.example.com AAAA", &[(28, "2001:db8::7")])
        .rows(
            "shop.example.com MX",
            &[(15, "20 b.example.com."), (15, "10 A.example.com.")],
        )
        .rows(
            "shop.example.com TXT",
            &[(16, "\"other\""), (16, "\"v=spf1 mx -all\"")],
        )
        .rows(
            "_dmarc.shop.example.com TXT",
            &[(16, "\"v=DMARC1; p=reject\"")],
        )
        .rows(
            "shop.example.com CAA",
            &[(257, "0 issue \"ca.example.net\"")],
        );
    let out = check(&m);
    assert_eq!(
        out,
        json!({
            "wujud": true,
            "alamat": { "ipv4": ["192.0.2.7"], "ipv6": ["2001:db8::7"] },
            "mel": { "status": "ada", "pelayan": ["a.example.com", "b.example.com"] },
            "spf": { "status": "ada", "dasar": "fail" },
            "dmarc": { "status": "ada", "dasar": "reject", "naik": 0 },
            "caa": { "status": "ada", "naik": 0, "terhad": true, "pengeluar": ["ca.example.net"] },
            "dnssec": "ada",
            "pertanyaan": 7,
            "gagal": [],
            "custom": { "ejen_peranan": "awam", "fungsi": "semak-domain", "sumber": "awam" }
        })
    );
    assert_eq!(m.sent.borrow().len(), 7);
}

#[test]
fn refuses_names_that_are_not_public_domains_without_a_lookup() {
    let long_label = format!("{}.com", "a".repeat(64));
    let long_name = format!("{}.com", ["a".repeat(63).as_str(); 4].join("."));
    for bad in [
        "",
        "localhost",
        "com",
        "192.0.2.7",
        "2001:db8::7",
        "a..com",
        ".example.com",
        "-a.com",
        "a-.com",
        "a_b.com",
        "a b.com",
        "a.com/x",
        "a.com?name=b.com",
        "a.com&type=A",
        "a@b.com",
        "bücher.example",
        "printer.local",
        "db.internal",
        "1.2.0.192.in-addr.arpa",
        "a.b.c.d.e.example.com",
        "a.com..",
        &long_label,
        &long_name,
    ] {
        let m = Mock::default();
        let e = run(&m, json!({ "domain": bad, "sumber": "awam" })).unwrap_err();
        assert_eq!(e, Ralat::BadDomain, "{bad}");
        assert!(m.sent.borrow().is_empty(), "{bad}");
    }
}

#[test]
fn accepts_upper_case_a_trailing_dot_and_punycode() {
    for (raw, wire) in [
        ("Example.COM.", "example.com"),
        ("xn--bcher-kva.example", "xn--bcher-kva.example"),
    ] {
        let m = Mock::default();
        run(&m, json!({ "domain": raw, "sumber": "ujian" })).unwrap();
        assert_eq!(m.sent.borrow()[0], format!("{DOH_BASE}?name={wire}&type=A"));
    }
}

#[test]
fn refuses_unknown_sources_and_malformed_input() {
    let m = Mock::default();
    for sumber in ["", "Awam", "deploy"] {
        let e = run(&m, json!({ "domain": DOMAIN, "sumber": sumber })).unwrap_err();
        assert_eq!(e, Ralat::BadSource);
    }
    for input in [
        json!({ "domain": DOMAIN }),
        json!({ "sumber": "awam" }),
        json!({ "domain": DOMAIN, "sumber": "awam", "url": "https://example.net" }),
        json!([]),
    ] {
        assert_eq!(run(&m, input).unwrap_err(), Ralat::BadInput);
    }
    assert_eq!(semak_domain(&m, None).unwrap_err(), Ralat::MissingInput);
    assert!(m.sent.borrow().is_empty());
}

#[test]
fn a_name_that_does_not_exist_costs_one_question() {
    let m = Mock::default().with("shop.example.com A", dns(3, false, &[]));
    let out = check(&m);
    assert_eq!(out["wujud"], json!(false));
    assert_eq!(out["pertanyaan"], json!(1));
    assert!(out.get("alamat").is_none());
    assert_eq!(m.sent.borrow().len(), 1);
}

#[test]
fn skips_the_cname_before_the_address() {
    let m = Mock::default().rows(
        "shop.example.com A",
        &[(5, "host.example.net."), (1, "198.51.100.4")],
    );
    assert_eq!(check(&m)["alamat"]["ipv4"], json!(["198.51.100.4"]));
}

#[test]
fn reads_what_spf_says_about_unlisted_senders() {
    for (record, policy) in [
        ("\"v=spf1 include:a.example -all\"", "fail"),
        ("\"V=SPF1 ~ALL\"", "softfail"),
        ("\"v=spf1 ?all\"", "neutral"),
        ("\"v=spf1 +all\"", "pass"),
        ("\"v=spf1 all\"", "pass"),
        ("\"v=spf1 a mx\"", "neutral"),
        ("\"v=spf1 redirect=_spf.example.com\"", "redirect"),
        ("\"v=spf1 redirect=_spf.example.com -all\"", "fail"),
        // A long record arrives as several strings that join without a space.
        ("\"v=spf1 include:a.exam\" \"ple -all\"", "fail"),
    ] {
        let m = Mock::default().rows("shop.example.com TXT", &[(16, record)]);
        assert_eq!(
            check(&m)["spf"],
            json!({ "status": "ada", "dasar": policy }),
            "{record}"
        );
    }
}

#[test]
fn spf_and_dmarc_records_that_repeat_are_reported_as_such() {
    let m = Mock::default()
        .rows(
            "shop.example.com TXT",
            &[(16, "\"v=spf1 -all\""), (16, "\"v=spf1 mx ~all\"")],
        )
        .rows(
            "_dmarc.shop.example.com TXT",
            &[(16, "\"v=DMARC1; p=none\""), (16, "\"v=DMARC1; p=reject\"")],
        );
    let out = check(&m);
    assert_eq!(out["spf"], json!({ "status": "berganda" }));
    assert_eq!(out["dmarc"], json!({ "status": "berganda", "naik": 0 }));
}

#[test]
fn text_that_only_looks_like_spf_or_dmarc_is_not_counted() {
    let m = Mock::default()
        .rows("shop.example.com TXT", &[(16, "\"v=spf10 -all\"")])
        .rows("_dmarc.shop.example.com TXT", &[(16, "\"p=reject\"")]);
    let out = check(&m);
    assert_eq!(out["spf"], json!({ "status": "tiada" }));
    assert_eq!(out["dmarc"], json!({ "status": "tiada" }));
}

#[test]
fn a_subdomain_inherits_dmarc_with_the_parents_subdomain_policy() {
    let parent = |record| Mock::default().rows("_dmarc.example.com TXT", &[(16, record)]);
    assert_eq!(
        check(&parent("\"v=DMARC1; p=reject; sp=none\""))["dmarc"],
        json!({ "status": "ada", "dasar": "none", "naik": 1 })
    );
    assert_eq!(
        check(&parent("\"v=DMARC1; p=quarantine\""))["dmarc"],
        json!({ "status": "ada", "dasar": "quarantine", "naik": 1 })
    );
    // On the domain itself `sp` does not apply.
    let own = Mock::default().rows(
        "_dmarc.shop.example.com TXT",
        &[(16, "\"v=DMARC1;p=REJECT;sp=none\"")],
    );
    assert_eq!(check(&own)["dmarc"]["dasar"], json!("reject"));
}

#[test]
fn a_subdomain_inherits_caa_and_the_nearest_set_decides() {
    let m = Mock::default().rows(
        "example.com CAA",
        // The raw form of `0 issue "pki.goog"`.
        &[(257, "\\# 15 00 05 69 73 73 75 65 70 6b 69 2e 67 6f 6f 67")],
    );
    assert_eq!(
        check(&m)["caa"],
        json!({ "status": "ada", "naik": 1, "terhad": true, "pengeluar": ["pki.goog"] })
    );
    let near = Mock::default()
        .rows("shop.example.com CAA", &[(257, "0 issue \";\"")])
        .rows("example.com CAA", &[(257, "0 issue \"ca.example.net\"")]);
    assert_eq!(
        check(&near)["caa"],
        json!({ "status": "ada", "naik": 0, "terhad": true, "pengeluar": [] })
    );
}

#[test]
fn caa_without_an_issue_record_restricts_nobody() {
    let m = Mock::default().rows(
        "shop.example.com CAA",
        &[(257, "0 iodef \"mailto:a@example.com\"")],
    );
    assert_eq!(check(&m)["caa"]["terhad"], json!(false));
}

#[test]
fn a_domain_that_refuses_mail_is_not_a_domain_without_mail_servers() {
    let m = Mock::default().rows("shop.example.com MX", &[(15, "0 .")]);
    assert_eq!(
        check(&m)["mel"],
        json!({ "status": "menolak", "pelayan": [] })
    );
    assert_eq!(check(&Mock::default())["mel"]["status"], json!("tiada"));
}

#[test]
fn dnssec_comes_from_the_validated_answer_or_the_ds_record() {
    assert_eq!(check(&Mock::default())["dnssec"], json!("tiada"));
    let ds = Mock::default().rows("shop.example.com DS", &[(43, "2371 13 2 00ff")]);
    assert_eq!(check(&ds)["dnssec"], json!("ada"));
}

#[test]
fn one_unanswered_question_is_unknown_and_never_absent() {
    let down = || Err("connection refused shop.example.com".to_string());
    let m = Mock::default()
        .with("shop.example.com AAAA", down())
        .with("shop.example.com MX", down())
        .with("shop.example.com TXT", dns(2, false, &[]))
        .with("shop.example.com DS", down())
        .with("_dmarc.shop.example.com TXT", down())
        .with(
            "shop.example.com CAA",
            Ok(Respons {
                kod: 503,
                badan: b"{}".to_vec(),
            }),
        );
    let out = check(&m);
    for part in ["mel", "spf", "dmarc", "caa"] {
        assert_eq!(out[part]["status"], json!("tidak_diketahui"), "{part}");
    }
    assert_eq!(out["dnssec"], json!("tidak_diketahui"));
    assert_eq!(
        out["gagal"],
        json!(["ipv6", "mel", "spf", "dnssec", "dmarc", "caa"])
    );
}

#[test]
fn errors_logs_and_labels_never_carry_the_domain() {
    let refused = Mock::default().with("shop.example.com A", dns(2, false, &[]));
    let down = Mock::default().with("shop.example.com A", Err(format!("no route to {DOMAIN}")));
    let e1 = run(&refused, json!({ "domain": DOMAIN, "sumber": "awam" })).unwrap_err();
    let e2 = run(&down, json!({ "domain": DOMAIN, "sumber": "awam" })).unwrap_err();
    let e3 = run(
        &down,
        json!({ "domain": format!("{DOMAIN}/x"), "sumber": "awam" }),
    )
    .unwrap_err();
    let e4 = run(&down, json!({ "domain": DOMAIN, "sumber": DOMAIN })).unwrap_err();
    let e5 = run(&down, json!({ DOMAIN: 1 })).unwrap_err();
    assert_eq!(e1.to_string(), "dns_failed: 2");
    assert_eq!(e2.to_string(), "upstream_error");
    let m = Mock::default();
    let out = check(&m);
    let mut seen = m.logs.borrow().join("\n");
    seen.push_str(&out.to_string());
    for e in [e1, e2, e3, e4, e5] {
        seen.push_str(&e.to_string());
    }
    assert!(!seen.contains("example"), "{seen}");
}
