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
