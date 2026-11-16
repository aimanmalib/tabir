//! tabir-cf: a Terminal 3 TEE contract that lets AI agents read Cloudflare
//! without ever holding the Cloudflare token.
//!
//! - `cf-baca` GETs one of five allow-listed API paths with a token read from
//!   `z:<tid>:secrets` inside the enclave.
//! - `cf-purge-url` purges up to 30 URLs, only for zones the tenant listed in
//!   `z:<tid>:dasar` under `purge_zon`.
//!
//! Each successful response carries a `custom` object; the node lifts it off
//! and stores it as audit labels on the activity-log entry.

pub mod fungsi;
pub mod hos;
pub mod ralat;
pub mod sahkan;

pub const CONTRACT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[cfg(target_arch = "wasm32")]
mod bindings {
    wit_bindgen::generate!({
        world: "tabir-cf",
        path: "wit",
        generate_all,
        default_bindings_module: "crate::bindings",
    });

    use self::exports::z::tabir_cf::contracts::{GenericInput, Guest};
    use crate::{fungsi, hos::HosT3};

    struct Component;

    impl Guest for Component {
        fn cf_baca(req: GenericInput) -> Result<Vec<u8>, String> {
            fungsi::cf_baca(&HosT3, req.input.as_deref()).map_err(String::from)
        }

        fn cf_purge_url(req: GenericInput) -> Result<Vec<u8>, String> {
            fungsi::cf_purge_url(&HosT3, req.input.as_deref()).map_err(String::from)
        }
    }

    export!(Component);
}

#[cfg(target_arch = "wasm32")]
pub(crate) use bindings::host;
