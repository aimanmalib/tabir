//! tabir-semak: a Terminal 3 TEE contract that checks one domain from public
//! DNS. It holds no secret and has no storage import, so it cannot reach the
//! sealed Cloudflare tokens that `tabir-cf` uses.
//!
//! `semak-domain` reads A, AAAA, MX, TXT, DMARC, CAA and DS over
//! DNS-over-HTTPS from one fixed host. The domain is never logged, never put
//! in an error and never put in the `custom` audit labels.

pub mod dns;
pub mod fungsi;
pub mod hos;
pub mod nama;
pub mod ralat;
pub mod tafsir;

pub const CONTRACT_VERSION: &str = env!("CARGO_PKG_VERSION");

#[cfg(target_arch = "wasm32")]
mod bindings {
    wit_bindgen::generate!({
        world: "tabir-semak",
        path: "wit",
        generate_all,
        default_bindings_module: "crate::bindings",
    });

    use self::exports::z::tabir_semak::contracts::{GenericInput, Guest};
    use crate::{fungsi, hos::HosT3};

    struct Component;

    impl Guest for Component {
        fn semak_domain(req: GenericInput) -> Result<Vec<u8>, String> {
            fungsi::semak_domain(&HosT3, req.input.as_deref()).map_err(String::from)
        }
    }

    export!(Component);
}

#[cfg(target_arch = "wasm32")]
pub(crate) use bindings::host;
