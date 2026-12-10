use serde_json::{json, Value};
use std::io::Write;
use std::process::{Command, Output, Stdio};

const SAMPLE: &str = include_str!("../experiments/status.json");

fn cli(args: &[&str], input: &str) -> Output {
    let mut child = Command::new(env!("CARGO_BIN_EXE_crow"))
        .args(args)
        .env_remove("ANTHROPIC_API_KEY")
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .unwrap();
    child
        .stdin
        .take()
        .unwrap()
        .write_all(input.as_bytes())
        .unwrap();
    child.wait_with_output().unwrap()
}

fn run(args: &[&str], input: &str) -> Value {
    let result = cli(args, input);
    assert!(
        result.status.success(),
        "{}",
        String::from_utf8_lossy(&result.stderr)
    );
    serde_json::from_slice(&result.stdout).unwrap()
}

#[test]
fn freezes_prefix_and_places_validated_wire_after_cache_breakpoint() {
    let source = cli(&["encode"], SAMPLE);
    assert!(source.status.success());
    let wire = String::from_utf8(source.stdout).unwrap();
    let prefix = run(&["prefix", "sonnet", "cx"], "");
    assert_eq!(prefix, run(&["prefix", "sonnet", "cx"], ""));
    assert_ne!(
        prefix["prefix_sha256"],
        run(&["prefix", "sonnet", "cl"], "")["prefix_sha256"]
    );
    let mut observed = json!({
        "prefix_sha256": prefix["prefix_sha256"],
        "observed_prefix_tokens": prefix["target_minimum_tokens"],
        "wire": wire
    });
    let args = ["cache-request", "sonnet", "cx"];
    let result = run(&args, &observed.to_string());
    assert_eq!(result["system"][0]["text"], prefix["prefix"]);
    assert_eq!(result["system"][0]["cache_control"]["type"], "ephemeral");
    assert_eq!(result["messages"][0]["content"][0]["text"], wire);
    assert!(result["messages"][0]["content"][0]
        .get("cache_control")
        .is_none());
    observed["observed_prefix_tokens"] = json!(1024);
    assert!(!cli(&args, &observed.to_string()).status.success());
    observed["observed_prefix_tokens"] = json!(1200);
    observed["prefix_sha256"] = json!("stale");
    assert!(!cli(&args, &observed.to_string()).status.success());
    observed["prefix_sha256"] = prefix["prefix_sha256"].clone();
    observed["wire"] = json!(wire.replace("|cx|", "|cl|"));
    assert!(!cli(&args, &observed.to_string()).status.success());
    observed["wire"] = json!(wire.replace("12 ", "99 "));
    assert!(!cli(&args, &observed.to_string()).status.success());
}

#[test]
fn reports_cold_warm_partial_missing_and_planned_writes_without_content() {
    let prefix = run(&["prefix", "haiku", "dn"], "");
    for (phase, read, write, expected, alert) in [
        ("cold", Some(0), Some(2100), "write", false),
        ("warm", Some(2100), Some(0), "hit", false),
        ("warm", Some(1900), Some(200), "partial", true),
        ("warm", Some(0), Some(2100), "write", true),
        ("warm", Some(0), Some(0), "miss", true),
        ("warm", None, None, "unknown", true),
        ("version_change", Some(0), Some(2100), "write", false),
    ] {
        let input = json!({
            "prefix_sha256": prefix["prefix_sha256"],
            "usage": {"cache_read_input_tokens":read, "cache_creation_input_tokens":write},
            "content": "UNEXPECTED-CONTENT"
        });
        let result = run(&["cache-log", "haiku", "dn", phase], &input.to_string());
        assert_eq!(result["result"], expected);
        assert_eq!(result["alert"], alert);
        assert_eq!(result["cache_read"], json!(read));
        assert_eq!(result["cache_write"], json!(write));
        assert!(!result.to_string().contains("UNEXPECTED-CONTENT"));
    }
}

#[test]
fn failed_provider_call_is_an_observation_with_unknown_usage() {
    let prefix = run(&["prefix", "sonnet", "cx"], "");
    let source = cli(&["encode"], SAMPLE);
    assert!(source.status.success());
    let input = json!({
        "prefix_sha256": prefix["prefix_sha256"],
        "observed_prefix_tokens": 1100,
        "wire": String::from_utf8(source.stdout).unwrap()
    });
    let result = run(
        &["cache-call", "sonnet", "cx", "claude-sonnet-4-6", "warm"],
        &input.to_string(),
    );
    assert_eq!(result["result"], "unknown");
    assert_eq!(result["alert"], true);
    assert_eq!(result["provider_error"], "Anthropic API credential missing");
}
