//! DNS-over-HTTPS in the JSON form (`?name=&type=`), one fixed host.

use serde_json::Value;

use crate::hos::Hos;
use crate::ralat::Ralat;

/// The only address this contract ever calls. The grant's `allowed_hosts`
/// names the same host.
pub const DOH_BASE: &str = "https://cloudflare-dns.com/dns-query";

const NOERROR: u64 = 0;
const NXDOMAIN: u64 = 3;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Jenis {
    A,
    Aaaa,
    Mx,
    Txt,
    Caa,
    Ds,
}

impl Jenis {
    pub fn name(self) -> &'static str {
        match self {
            Jenis::A => "A",
            Jenis::Aaaa => "AAAA",
            Jenis::Mx => "MX",
            Jenis::Txt => "TXT",
            Jenis::Caa => "CAA",
            Jenis::Ds => "DS",
        }
    }

    fn number(self) -> u64 {
        match self {
            Jenis::A => 1,
            Jenis::Aaaa => 28,
            Jenis::Mx => 15,
            Jenis::Txt => 16,
            Jenis::Caa => 257,
            Jenis::Ds => 43,
        }
    }
}

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Jawapan {
    /// False when the name does not exist (NXDOMAIN).
    pub exists: bool,
    /// The resolver checked the DNSSEC signatures of this answer.
    pub validated: bool,
    /// Data of the records of the type asked for; a CNAME on the way is skipped.
    pub data: Vec<String>,
}

/// `name` must come from `nama::domain`, so it needs no escaping in the URL.
pub fn ask(hos: &dyn Hos, name: &str, jenis: Jenis) -> Result<Jawapan, Ralat> {
    let url = format!("{DOH_BASE}?name={name}&type={}", jenis.name());
    let resp = hos.get(&url).map_err(|_| Ralat::Upstream)?;
    if resp.kod != 200 {
        return Err(Ralat::Upstream);
    }
    let body: Value = serde_json::from_slice(&resp.badan).map_err(|_| Ralat::Upstream)?;
    let status = body["Status"].as_u64().ok_or(Ralat::Upstream)?;
    if status != NOERROR && status != NXDOMAIN {
        return Err(Ralat::DnsFailed(status));
    }
    let data = body["Answer"]
        .as_array()
        .map(|rows| {
            rows.iter()
                .filter(|r| r["type"].as_u64() == Some(jenis.number()))
                .filter_map(|r| r["data"].as_str().map(str::to_string))
                .collect()
        })
        .unwrap_or_default();
    Ok(Jawapan {
        exists: status == NOERROR,
        validated: body["AD"].as_bool() == Some(true),
        data,
    })
}
