//! `semak-domain`: ask DNS, read the answers, say what is there.

use std::cell::{Cell, RefCell};
use std::net::IpAddr;

use serde::Deserialize;
use serde_json::{json, Value};

use crate::dns::{ask, Jawapan, Jenis};
use crate::hos::Hos;
use crate::nama;
use crate::ralat::Ralat;
use crate::tafsir::{self, Rekod};

const ROLE: &str = "awam";
const FUNCTION: &str = "semak-domain";
/// Who asked: a visitor, or our own tests. Counted apart from the log.
const SOURCES: [&str; 2] = ["awam", "ujian"];
/// Most values of one kind passed on, so an odd zone cannot swell the answer.
const MAX_VALUES: usize = 16;
/// Status of a part whose question got no usable answer.
const UNKNOWN: &str = "tidak_diketahui";

#[derive(Deserialize)]
#[serde(deny_unknown_fields)]
struct Input {
    domain: String,
    sumber: String,
}

/// Counts the questions and remembers which kinds went unanswered.
struct Penyoal<'a> {
    hos: &'a dyn Hos,
    asked: Cell<u32>,
    failed: RefCell<Vec<&'static str>>,
}

impl Penyoal<'_> {
    fn ask(&self, name: &str, jenis: Jenis) -> Result<Jawapan, Ralat> {
        self.asked.set(self.asked.get() + 1);
        ask(self.hos, name, jenis)
    }

    /// One unanswered question leaves its part unknown; the rest still counts.
    fn try_ask(&self, name: &str, jenis: Jenis, part: &'static str) -> Option<Jawapan> {
        let answer = self.ask(name, jenis).ok();
        if answer.is_none() {
            self.failed.borrow_mut().push(part);
        }
        answer
    }
}

fn addresses(answer: Option<&Jawapan>) -> Vec<String> {
    answer
        .map(|j| {
            j.data
                .iter()
                .filter_map(|d| d.parse::<IpAddr>().ok())
                .map(|ip| ip.to_string())
                .take(MAX_VALUES)
                .collect()
        })
        .unwrap_or_default()
}

fn mail(answer: Option<&Jawapan>) -> Value {
    let Some(j) = answer else {
        return json!({ "status": UNKNOWN });
    };
    let (mut hosts, refuses) = tafsir::mx(&j.data);
    hosts.truncate(MAX_VALUES);
    let status = match (refuses, hosts.is_empty()) {
        (true, _) => "menolak",
        (false, true) => "tiada",
        (false, false) => "ada",
    };
    json!({ "status": status, "pelayan": hosts })
}

fn spf(answer: Option<&Jawapan>) -> Value {
    match answer.map(|j| tafsir::spf(&j.data)) {
        None => json!({ "status": UNKNOWN }),
        Some(Rekod::None) => json!({ "status": "tiada" }),
        Some(Rekod::Many) => json!({ "status": "berganda" }),
        Some(Rekod::One(policy)) => json!({ "status": "ada", "dasar": policy }),
    }
}

/// The nearest DMARC record, from the name up to its two-label parent. `naik`
/// is how many labels up it was found; a parent's `sp=` applies below it.
fn dmarc(q: &Penyoal, domain: &str) -> Value {
    for (up, name) in nama::climb(domain).into_iter().enumerate() {
        let Some(j) = q.try_ask(&format!("_dmarc.{name}"), Jenis::Txt, "dmarc") else {
            return json!({ "status": UNKNOWN });
        };
        match tafsir::dmarc(&j.data) {
            Rekod::None => {}
            Rekod::Many => return json!({ "status": "berganda", "naik": up }),
            Rekod::One(d) => {
                let policy = match d.subdomains {
                    Some(sp) if up > 0 => sp,
                    _ => d.policy,
                };
                return json!({ "status": "ada", "dasar": policy, "naik": up });
            }
        }
    }
    json!({ "status": "tiada" })
}

/// The nearest CAA set decides alone; an empty one passes to the parent.
fn caa(q: &Penyoal, domain: &str) -> Value {
    for (up, name) in nama::climb(domain).into_iter().enumerate() {
        let Some(j) = q.try_ask(name, Jenis::Caa, "caa") else {
            return json!({ "status": UNKNOWN });
        };
        if !j.data.is_empty() {
            let mut found = tafsir::caa(&j.data);
            found.issuers.truncate(MAX_VALUES);
            return json!({
                "status": "ada", "naik": up,
                "terhad": found.restricted, "pengeluar": found.issuers,
            });
        }
    }
    json!({ "status": "tiada" })
}

fn dnssec(validated: bool, ds: Option<&Jawapan>) -> &'static str {
    match ds {
        _ if validated => "ada",
        None => UNKNOWN,
        Some(j) if j.data.is_empty() => "tiada",
        Some(_) => "ada",
    }
}

pub fn semak_domain(hos: &dyn Hos, input: Option<&[u8]>) -> Result<Vec<u8>, Ralat> {
    let bytes = input.ok_or(Ralat::MissingInput)?;
    let req: Input = serde_json::from_slice(bytes).map_err(|_| Ralat::BadInput)?;
    let source = SOURCES
        .into_iter()
        .find(|s| *s == req.sumber)
        .ok_or(Ralat::BadSource)?;
    let domain = nama::domain(&req.domain)?;

    let q = Penyoal {
        hos,
        asked: Cell::new(0),
        failed: RefCell::new(Vec::new()),
    };
    // Without this answer there is nothing to say, so its failure is the call's.
    let a = q.ask(&domain, Jenis::A)?;
    let mut out = if a.exists {
        let aaaa = q.try_ask(&domain, Jenis::Aaaa, "ipv6");
        let mx = q.try_ask(&domain, Jenis::Mx, "mel");
        let txt = q.try_ask(&domain, Jenis::Txt, "spf");
        let ds = q.try_ask(&domain, Jenis::Ds, "dnssec");
        json!({
            "wujud": true,
            "alamat": { "ipv4": addresses(Some(&a)), "ipv6": addresses(aaaa.as_ref()) },
            "mel": mail(mx.as_ref()),
            "spf": spf(txt.as_ref()),
            "dmarc": dmarc(&q, &domain),
            "caa": caa(&q, &domain),
            "dnssec": dnssec(a.validated, ds.as_ref()),
        })
    } else {
        json!({ "wujud": false })
    };
    let failed = q.failed.take();
    hos.log(&format!(
        "{FUNCTION} source={source} questions={} unanswered={}",
        q.asked.get(),
        failed.len()
    ));
    out["pertanyaan"] = json!(q.asked.get());
    out["gagal"] = json!(failed);
    out["custom"] = json!({ "ejen_peranan": ROLE, "fungsi": FUNCTION, "sumber": source });
    serde_json::to_vec(&out).map_err(|_| Ralat::BadInput)
}
