//! The two host calls this contract needs, behind a trait so the logic can be
//! tested natively. Deliberately separate from `tabir-cf`: sharing its trait
//! would bring the kv-store import along.

#[derive(Debug, Clone)]
pub struct Respons {
    pub kod: u16,
    pub badan: Vec<u8>,
}

pub trait Hos {
    /// GET `url`, asking for the DNS JSON format.
    fn get(&self, url: &str) -> Result<Respons, String>;
    fn log(&self, line: &str);
}

/// The live host inside the T3 enclave.
#[cfg(target_arch = "wasm32")]
pub struct HosT3;

#[cfg(target_arch = "wasm32")]
impl Hos for HosT3 {
    fn get(&self, url: &str) -> Result<Respons, String> {
        use crate::host::interfaces::http;
        let resp = http::call(&http::Request {
            method: http::Verb::Get,
            url: url.to_string(),
            headers: Some(vec![(
                "Accept".to_string(),
                "application/dns-json".to_string(),
            )]),
            payload: None,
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
