//! The host calls the contract needs, behind a trait so the logic can be
//! tested natively with a mock host.

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Kaedah {
    Get,
    Post,
}

#[derive(Debug, Clone)]
pub struct Permintaan {
    pub kaedah: Kaedah,
    pub url: String,
    pub headers: Vec<(String, String)>,
    pub badan: Option<Vec<u8>>,
}

#[derive(Debug, Clone)]
pub struct Respons {
    pub kod: u16,
    pub badan: Vec<u8>,
}

pub trait Hos {
    /// Tenant DID as lowercase hex, for `z:<tid>:<map>` names.
    fn tenant_hex(&self) -> String;
    fn kv_get(&self, map: &str, key: &[u8]) -> Result<Option<Vec<u8>>, String>;
    fn http(&self, req: &Permintaan) -> Result<Respons, String>;
    fn log(&self, line: &str);
}

pub fn hex(bytes: &[u8]) -> String {
    const DIGITS: &[u8; 16] = b"0123456789abcdef";
    let mut out = String::with_capacity(bytes.len() * 2);
    for b in bytes {
        out.push(DIGITS[usize::from(b >> 4)] as char);
        out.push(DIGITS[usize::from(b & 0x0f)] as char);
    }
    out
}

pub fn map_name(hos: &dyn Hos, tail: &str) -> String {
    format!("z:{}:{tail}", hos.tenant_hex())
}

/// The live host inside the T3 enclave.
#[cfg(target_arch = "wasm32")]
pub struct HosT3;

#[cfg(target_arch = "wasm32")]
impl Hos for HosT3 {
    fn tenant_hex(&self) -> String {
        hex(&crate::host::tenant::tenant_context::tenant_did())
    }

    fn kv_get(&self, map: &str, key: &[u8]) -> Result<Option<Vec<u8>>, String> {
        crate::host::interfaces::kv_store::get(map, key)
    }

    fn http(&self, req: &Permintaan) -> Result<Respons, String> {
        use crate::host::interfaces::http;
        let method = match req.kaedah {
            Kaedah::Get => http::Verb::Get,
            Kaedah::Post => http::Verb::Post,
        };
        let resp = http::call(&http::Request {
            method,
            url: req.url.clone(),
            headers: Some(req.headers.clone()),
            payload: req.badan.clone(),
        })?;
        Ok(Respons {
            kod: resp.code,
            badan: resp.payload,
        })
    }

    fn log(&self, line: &str) {
        let _ = crate::host::interfaces::logging::info(line);
    }
}
