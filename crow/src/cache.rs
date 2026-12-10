use crate::{decode, hash, parse_wire, Result, BOOK};
use serde_json::{json, Value};
use std::io::Write;
use std::process::{Command, Stdio};

const SCHEMA: &str = include_str!("../prefix/schema.txt");
const WORKED_CASES: &str = include_str!("../prefix/haiku.txt");
const VERSION_MARGIN: u64 = 32;

struct Prefix {
    profile: String,
    receiver: String,
    minimum: u64,
    text: String,
    checksum: String,
    codebook: String,
}

impl Prefix {
    fn build(profile: &str, receiver: &str) -> Result<Self> {
        let minimum = match profile {
            "sonnet" | "opus" => 1024,
            "haiku" => 2048,
            _ => return Err("unknown cache profile"),
        };
        let persona = match receiver {
            "cx" => "Codex: expand the handoff into an implementation brief for the coding agent.",
            "cl" => {
                "Claude: expand the handoff into a review brief and preserve all factual claims."
            }
            "gk" => {
                "Grok: summarize the public engineering status without inferring missing details."
            }
            "dn" => "Diogenes Nano: give a short public answer preserving the next action.",
            _ => return Err("unknown receiver dialect"),
        };
        let supplement = if profile == "haiku" { WORKED_CASES } else { "" };
        let codebook = hash(BOOK);
        let (dictionary, _) = BOOK
            .split_once("\n% Local code for template and reference handling.")
            .ok_or("receiver dictionary boundary missing")?;
        let text = format!(
            "CODEBOOK\nWire version {}\n{dictionary}\n\nSCHEMA\n{SCHEMA}\n{supplement}\nDIALECT\n{receiver}: use the canonical wire codes.\n\nPERSONA\n{persona}\n\nTOOLS\n[]\n",
            &codebook[..4]
        );
        let checksum = hash(&text);
        Ok(Self {
            profile: profile.to_owned(),
            receiver: receiver.to_owned(),
            minimum,
            text,
            checksum,
            codebook,
        })
    }

    fn manifest(&self) -> Value {
        json!({
            "profile": self.profile, "receiver": self.receiver,
            "prefix_sha256": self.checksum, "codebook_sha256": self.codebook,
            "minimum_tokens": self.minimum, "target_minimum_tokens": self.minimum + VERSION_MARGIN,
            "prefix": self.text
        })
    }

    fn request(&self, input: &Value) -> Result<Value> {
        let observed = input["observed_prefix_tokens"]
            .as_u64()
            .ok_or("provider prefix count required")?;
        if input["prefix_sha256"].as_str() != Some(self.checksum.as_str()) {
            return Err("token count belongs to a different prefix");
        }
        if observed < self.minimum + VERSION_MARGIN {
            return Err("provider prefix count is below the cache target");
        }
        let wire = input["wire"].as_str().ok_or("Crow Wire required")?;
        let (header, _) = parse_wire(wire)?;
        if header.to != self.receiver {
            return Err("wire receiver differs from the frozen prefix");
        }
        // Validate the complete message against the public codebook before building a request.
        decode(wire, &self.codebook[..4])?;
        Ok(json!({
            "system": [{"type":"text", "text":self.text, "cache_control":{"type":"ephemeral"}}],
            "messages": [{"role":"user", "content":[{"type":"text","text":wire}]}]
        }))
    }

    fn metric(&self, phase: &str, usage: &Value) -> Result<Value> {
        if !matches!(phase, "cold" | "warm" | "version_change") {
            return Err("unknown cache phase");
        }
        let read = usage["cache_read_input_tokens"].as_u64();
        let write = usage["cache_creation_input_tokens"].as_u64();
        let result = match (read, write) {
            (Some(1..), Some(0)) => "hit",
            (Some(1..), Some(1..)) => "partial",
            (Some(0), Some(1..)) => "write",
            (Some(0), Some(0)) => "miss",
            _ => "unknown",
        };
        Ok(json!({
            "event": "crow_cache_usage",
            "profile": self.profile,
            "receiver": self.receiver,
            "prefix_sha256": self.checksum,
            "phase": phase,
            "cache_read": read,
            "cache_write": write,
            "result": result,
            "alert": match phase {
                "warm" => result != "hit",
                _ => !matches!(result, "hit" | "write"),
            }
        }))
    }
}

fn object(input: &str) -> Result<Value> {
    let value: Value = serde_json::from_str(input).map_err(|_| "invalid cache JSON")?;
    if !value.is_object() {
        return Err("cache input must be an object");
    }
    Ok(value)
}

fn curl_option(value: &str) -> String {
    // Config is fed on stdin, so both authorization and the body stay out of argv.
    let escaped = value
        .replace('\\', "\\\\")
        .replace('"', "\\\"")
        .replace('\n', "\\n")
        .replace('\r', "\\r")
        .replace('\t', "\\t");
    format!("\"{escaped}\"")
}

fn call_provider(model: &str, profile: &str, mut request: Value) -> Result<Value> {
    if model.len() > 80
        || !model.starts_with("claude-")
        || !model.split('-').any(|part| part == profile)
        || !model
            .bytes()
            .all(|c| c.is_ascii_lowercase() || c.is_ascii_digit() || c == b'-')
    {
        return Err("model does not match the cache profile");
    }
    let key = std::env::var("ANTHROPIC_API_KEY").map_err(|_| "Anthropic API credential missing")?;
    if !(20..=256).contains(&key.len())
        || !key
            .bytes()
            .all(|b| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_'))
    {
        return Err("invalid Anthropic API credential");
    }
    request["model"] = json!(model);
    request["max_tokens"] = json!(32);
    let config = format!(
        "header = {}\ndata-binary = {}\n",
        curl_option(&format!("x-api-key: {key}")),
        curl_option(&request.to_string()),
    );
    let mut child = Command::new("curl")
        .env_remove("ANTHROPIC_API_KEY")
        .args([
            "-q",
            "--silent",
            "--fail",
            "--max-time",
            "25",
            "--max-filesize",
            "65536",
            "--proto",
            "=https",
            "--header",
            "anthropic-version: 2023-06-01",
            "--header",
            "content-type: application/json",
            "--config",
            "-",
            "https://api.anthropic.com/v1/messages",
        ])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "cannot start HTTPS client")?;
    let written = child
        .stdin
        .take()
        .ok_or("HTTPS input pipe unavailable")?
        .write_all(config.as_bytes());
    let response = child
        .wait_with_output()
        .map_err(|_| "provider call failed")?;
    if written.is_err() || !response.status.success() {
        return Err("provider call failed");
    }
    object(std::str::from_utf8(&response.stdout).map_err(|_| "invalid provider response")?)
}

pub fn run(args: &[String], input: Option<&str>) -> Result<String> {
    let value = match args {
        [cmd, model, receiver] if cmd == "prefix" => Prefix::build(model, receiver)?.manifest(),
        [cmd, model, receiver] if cmd == "cache-request" => {
            Prefix::build(model, receiver)?.request(&object(input.ok_or("cache request required")?)?)?
        }
        [cmd, model, receiver, phase] if cmd == "cache-log" => {
            let input = object(input.ok_or("cache usage required")?)?;
            let prefix = Prefix::build(model, receiver)?;
            if input["prefix_sha256"].as_str() != Some(prefix.checksum.as_str()) {
                return Err("usage belongs to a different prefix");
            }
            prefix.metric(phase, &input["usage"])?
        }
        [cmd, profile, receiver, model, phase] if cmd == "cache-call" => {
            let prefix = Prefix::build(profile, receiver)?;
            prefix.metric(phase, &Value::Null)?;
            let request = prefix.request(&object(input.ok_or("cache request required")?)?)?;
            // Count provider failures as unknown. Do not log errors or model-generated text.
            match call_provider(model, profile, request) {
                Ok(response) => prefix.metric(phase, &response["usage"])?,
                Err(error) => {
                    let mut record = prefix.metric(phase, &Value::Null)?;
                    record["provider_error"] = json!(error);
                    record
                }
            }
        }
        _ => return Err("usage: crow prefix PROFILE TO | crow cache-request PROFILE TO | crow cache-log PROFILE TO PHASE | crow cache-call PROFILE TO MODEL PHASE"),
    };
    Ok(format!("{value}\n"))
}
