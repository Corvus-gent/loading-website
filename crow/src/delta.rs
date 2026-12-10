use crate::{decode, parse_rows, parse_wire, prolog, rendered_rows, wire_message, Result};
use serde_json::{json, Value};

pub fn run(action: &str, input: &str, version: &str) -> Result<String> {
    let source: Value = serde_json::from_str(input).map_err(|_| "invalid reference context")?;
    let id = source["id"]
        .as_u64()
        .filter(|n| (1..=999).contains(n))
        .ok_or("invalid reference ID")?;
    let base = source["base"].as_str().ok_or("missing retained base")?;
    let (header, _) = parse_wire(base)?;
    if header.fidelity == "L0" {
        return Err("references require a semantic fidelity");
    }
    let base: Value =
        serde_json::from_str(&decode(base, version)?).map_err(|_| "invalid base status")?;
    let marker = format!("^{id}");
    if action == "delta" {
        if !source["status"].is_object() {
            return Err("missing target status");
        }
        let input = json!({"base":base, "status":source["status"]});
        let edits = rendered_rows(&prolog("delta", input.to_string().as_bytes())?)?;
        let body = if edits.is_empty() {
            marker
        } else {
            format!("{marker}\n{edits}")
        };
        return wire_message(&header, &body);
    }

    let wire = source["wire"].as_str().ok_or("missing reference wire")?;
    let (received, body) = parse_wire(wire)?;
    if received.version != version {
        return Err("?cb");
    }
    if received != header {
        return Err("reference header differs from the retained base");
    }
    let rows = parse_rows(body, 1, 5)?;
    if rows[0] != marker {
        return Err("reference ID differs from the retained base");
    }
    let input = json!({"base":base, "edits":&rows[1..]});
    let status = prolog("resolve", input.to_string().as_bytes())?;
    Ok(format!("{status}\n"))
}
