use serde_json::Value;
use std::io::Write;
use std::process::{Command, Output, Stdio};

const SAMPLE: &str = include_str!("../experiments/status.json");

fn cli(args: &[&str], input: &str) -> Output {
    let mut child = Command::new(env!("CARGO_BIN_EXE_crow"))
        .args(args)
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

fn successful(args: &[&str], input: &str) -> String {
    let output = cli(args, input);
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    String::from_utf8(output.stdout).unwrap()
}

#[test]
fn round_trips_all_tiers_and_nondefault_fields() {
    let variant = SAMPLE
        .replace("Ubuntu", "Debian")
        .replace("green", "pending")
        .replace("none", "review")
        .replace("\n", "\n\n");
    for fidelity in ["L0", "L1", "L2"] {
        let wire = successful(
            &[
                "encode",
                "--to",
                "cl",
                "--fidelity",
                fidelity,
                "--persona",
                "reviewer",
            ],
            &variant,
        );
        assert!(wire.contains(&format!("|cl|{fidelity}|reviewer\n")));
        let decoded = successful(&["decode"], &wire);
        if fidelity == "L0" {
            assert_eq!(decoded, variant);
        }
        assert_eq!(
            serde_json::from_str::<Value>(&decoded).unwrap(),
            serde_json::from_str::<Value>(&variant).unwrap()
        );
    }
}

#[test]
fn requires_codebook_handshake_and_rejects_untrusted_data() {
    let wire = successful(&["encode"], SAMPLE);
    let incompatible = format!(
        "{}{}",
        if wire.starts_with("ffff") {
            "0000"
        } else {
            "ffff"
        },
        &wire[4..]
    );
    let response = cli(&["decode"], &incompatible);
    assert_eq!(response.status.code(), Some(2));
    assert_eq!(response.stdout, b"?cb\n");
    let extra_field =
        SAMPLE.trim_end().strip_suffix('}').unwrap().to_string() + ",\"free_text\":\"blocked\"}";
    let trailing = format!("{SAMPLE}not part of the JSON");
    for bad in [
        extra_field,
        trailing,
        SAMPLE.replace("Whitney", "unknown"),
        SAMPLE.replace("\":7", "\":1000"),
    ] {
        let result = cli(&["encode", "--fidelity", "L0"], &bad);
        assert!(!result.status.success());
        assert!(result.stdout.is_empty());
    }
    for body in [
        "12 7 w u\n41\n9 6 h\n8\n42 1 1\n",
        "12 07 w u\n41\n9 6 h\n8",
        "12 7 w u\n42 1 1\n9 6 h\n8",
    ] {
        let malformed = format!("{}\n{body}", wire.lines().next().unwrap());
        assert!(!cli(&["decode"], &malformed).status.success());
    }
}

#[test]
fn template_reference_and_delta_preserve_facts() {
    let source: Value = serde_json::from_str(SAMPLE).unwrap();
    let base = successful(&["encode"], SAMPLE);
    let template = successful(&["template"], SAMPLE);
    assert!(template.contains("#12(7,w,u)"));
    assert_eq!(
        serde_json::from_str::<Value>(&successful(&["decode"], &template)).unwrap(),
        source
    );
    assert!(!cli(&["template", "--fidelity", "L0"], SAMPLE)
        .status
        .success());

    let mut changed = source.clone();
    changed["task"] = serde_json::json!(17);
    changed["ci"] = serde_json::json!("red");
    changed["next_project"] = serde_json::json!("Whitney");
    changed["risk"] = serde_json::json!("review");
    let encode_delta = |target: &Value, retained: &str| {
        let input = serde_json::json!({"id":41,"base":retained,"status":target});
        successful(&["delta"], &input.to_string())
    };
    let resolve = |wire: &str, id: u64, retained: &str| {
        cli(
            &["resolve"],
            &serde_json::json!({"id":id,"base":retained,"wire":wire}).to_string(),
        )
    };
    let reference = encode_delta(&source, &base);
    assert_eq!(reference.lines().nth(1), Some("^41"));
    for (wire, expected) in [
        (reference, &source),
        (encode_delta(&changed, &base), &changed),
    ] {
        assert!(!cli(&["decode"], &wire).status.success());
        let result = resolve(&wire, 41, &base);
        assert!(result.status.success());
        assert_eq!(
            &serde_json::from_slice::<Value>(&result.stdout).unwrap(),
            expected
        );
        assert!(!resolve(&wire, 42, &base).status.success());
    }
    let risky = successful(&["encode"], &changed.to_string());
    let mut risk_cleared = changed.clone();
    risk_cleared["risk"] = serde_json::json!("none");
    let wire = encode_delta(&risk_cleared, &risky);
    assert!(wire.contains("\n-7\n"));
    assert!(!resolve(&(wire.clone() + "-7\n"), 41, &risky)
        .status
        .success());
    assert!(!resolve(&wire.replace("|cx|", "|cl|"), 41, &risky)
        .status
        .success());
    let result = resolve(&wire, 41, &risky);
    assert!(result.status.success());
    assert_eq!(
        serde_json::from_slice::<Value>(&result.stdout).unwrap(),
        risk_cleared
    );
}
