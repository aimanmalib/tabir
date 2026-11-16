//! Named contract errors.
//!
//! Every error crosses the WIT boundary as `"<code>: <detail>"`. The code is
//! stable so the CLI can translate it; the detail never carries a secret, a
//! token, or an upstream response body.

use std::fmt;

#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Ralat {
    /// The request had no input bytes.
    MissingInput,
    /// The input was not valid JSON for this function.
    BadInput(String),
    /// `akaun` is not a valid account label.
    BadAccount,
    /// No token is sealed for this account label.
    AccountNotSealed,
    /// `laluan` is not on the allow-list.
    PathNotAllowed,
    /// A query key outside `page`, `per_page`, `name`, `type`, or a bad value.
    QueryNotAllowed(String),
    /// `peranan` is not a valid label.
    BadRole,
    /// `zon_id` is not 32 lowercase hex characters.
    BadZoneId,
    /// The zone is not in the tenant's purge policy.
    ZoneNotAllowed,
    /// The purge policy map is missing or malformed.
    PolicyUnavailable,
    /// URL count outside 1..=30.
    UrlCount,
    /// A URL that is not https, or whose host is outside the zone.
    UrlNotAllowed(usize),
    /// Reading the KV store failed.
    Store,
    /// The outbound call failed before a response arrived.
    Upstream,
    /// Cloudflare answered with something that is not a JSON object.
    UpstreamNotJson(u16),
}

impl Ralat {
    pub fn code(&self) -> &'static str {
        match self {
            Ralat::MissingInput => "missing_input",
            Ralat::BadInput(_) => "bad_input",
            Ralat::BadAccount => "bad_account",
            Ralat::AccountNotSealed => "account_not_sealed",
            Ralat::PathNotAllowed => "path_not_allowed",
            Ralat::QueryNotAllowed(_) => "query_not_allowed",
            Ralat::BadRole => "bad_role",
            Ralat::BadZoneId => "bad_zone_id",
            Ralat::ZoneNotAllowed => "zone_not_allowed",
            Ralat::PolicyUnavailable => "policy_unavailable",
            Ralat::UrlCount => "url_count",
            Ralat::UrlNotAllowed(_) => "url_not_allowed",
            Ralat::Store => "store_error",
            Ralat::Upstream => "upstream_error",
            Ralat::UpstreamNotJson(_) => "upstream_not_json",
        }
    }
}

impl fmt::Display for Ralat {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        let code = self.code();
        match self {
            Ralat::BadInput(why) => write!(f, "{code}: {why}"),
            Ralat::QueryNotAllowed(key) => write!(f, "{code}: {key}"),
            Ralat::UrlNotAllowed(index) => write!(f, "{code}: url[{index}]"),
            Ralat::UpstreamNotJson(status) => write!(f, "{code}: HTTP {status}"),
            _ => f.write_str(code),
        }
    }
}

impl From<Ralat> for String {
    fn from(e: Ralat) -> String {
        e.to_string()
    }
}
