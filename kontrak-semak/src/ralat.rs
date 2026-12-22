//! Named contract errors. The code is stable so callers can translate it. No
//! variant carries the domain or anything a DNS server answered.

use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Ralat {
    /// The request had no input bytes.
    MissingInput,
    /// The input was not valid JSON for this function.
    BadInput,
    /// `domain` is not a public host name.
    BadDomain,
    /// `sumber` is not `awam` or `ujian`.
    BadSource,
    /// The DNS service could not be reached or did not answer in its format.
    Upstream,
    /// The DNS service answered with an error code (2 = SERVFAIL).
    DnsFailed(u64),
}

impl Ralat {
    pub fn code(&self) -> &'static str {
        match self {
            Ralat::MissingInput => "missing_input",
            Ralat::BadInput => "bad_input",
            Ralat::BadDomain => "bad_domain",
            Ralat::BadSource => "bad_source",
            Ralat::Upstream => "upstream_error",
            Ralat::DnsFailed(_) => "dns_failed",
        }
    }
}

impl fmt::Display for Ralat {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match self {
            Ralat::DnsFailed(status) => write!(f, "{}: {status}", self.code()),
            _ => f.write_str(self.code()),
        }
    }
}

impl From<Ralat> for String {
    fn from(e: Ralat) -> String {
        e.to_string()
    }
}
