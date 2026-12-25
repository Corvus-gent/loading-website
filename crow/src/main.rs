use serde_json::Value;
use sha2::{Digest, Sha256};
use std::io::{self, Read, Write};
use std::path::PathBuf;
use std::process::{Command, ExitCode, Stdio};

mod cache;
mod delta;

type Result<T> = std::result::Result<T, &'static str>;
const MAX_INPUT: usize = 16_384;
const BOOK: &str = include_str!("../codebook.pl");
const USAGE: &str = "usage: crow encode|template [--to cx|cl|gk|dn] [--fidelity L0|L1|L2] [--persona builder|reviewer] | crow decode|delta|resolve";

#[derive(Debug, PartialEq, Eq)]
struct Header<'a> {
    version: &'a str,
    to: &'a str,
    fidelity: &'a str,
    persona: Option<&'a str>,
}

impl Header<'_> {
    fn validate(&self) -> Result<()> {
        if self.version.len() != 4
            || !self
                .version
                .bytes()
                .all(|b| b.is_ascii_digit() || (b'a'..=b'f').contains(&b))
            || !matches!(self.to, "cx" | "cl" | "gk" | "dn")
            || !matches!(self.fidelity, "L0" | "L1" | "L2")
            || self
                .persona
                .is_some_and(|p| !matches!(p, "builder" | "reviewer"))
        {
            return Err("invalid wire header");
        }
        Ok(())
    }

    fn render(&self) -> String {
        let header = format!("{}|{}|{}", self.version, self.to, self.fidelity);
        match self.persona {
            Some(persona) => format!("{header}|{persona}"),
            None => header,
        }
    }
}

fn hash(source: &str) -> String {
    format!("{:x}", Sha256::digest(source.as_bytes()))
}

fn parse_wire(input: &str) -> Result<(Header<'_>, &str)> {
    let (line, body) = input.split_once('\n').ok_or("missing wire body")?;
    let fields: Vec<_> = line.split('|').collect();
    let (version, to, fidelity, persona) = match fields.as_slice() {
        [version, to, fidelity] => (*version, *to, *fidelity, None),
        [version, to, fidelity, persona] => (*version, *to, *fidelity, Some(*persona)),
        _ => return Err("invalid wire header"),
    };
    let header = Header {
        version,
        to,
        fidelity,
        persona,
    };
    header.validate()?;
    Ok((header, body.strip_suffix('\n').unwrap_or(body)))
}

fn prolog(operation: &'static str, input: &[u8]) -> Result<Value> {
    let local = PathBuf::from(env!("CARGO_MANIFEST_DIR")).join("codebook.pl");
    let book = std::env::var_os("CROW_CODEBOOK")
        .map(PathBuf::from)
        .unwrap_or(local);
    if std::fs::read(&book).map_err(|_| "codebook file unavailable")? != BOOK.as_bytes() {
        return Err("codebook differs from the one pinned into this binary");
    }
    let engine = std::env::var_os("SWIPL").unwrap_or_else(|| "swipl".into());
    let mut child = Command::new(engine)
        .env_remove("ANTHROPIC_API_KEY")
        .args(["-q", "-f", "none", "-s"])
        .arg(book)
        .args(["-g", "main", "-t", "halt", "--", operation])
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::null())
        .spawn()
        .map_err(|_| "cannot start SWI-Prolog")?;
    let written = child
        .stdin
        .take()
        .ok_or("Prolog input pipe unavailable")?
        .write_all(input);
    let output = child
        .wait_with_output()
        .map_err(|_| "Prolog worker failed")?;
    if written.is_err() || !output.status.success() {
        return Err("message is outside the public codebook");
    }
    serde_json::from_slice(&output.stdout).map_err(|_| "invalid Prolog result")
}

fn encode(input: &str, header: &Header<'_>, operation: &'static str) -> Result<String> {
    header.validate()?;
    if operation == "template" && header.fidelity == "L0" {
        return Err("templates require a semantic fidelity");
    }
    // The JSON reader must consume the entire input before L0 may carry it verbatim.
    serde_json::from_str::<Value>(input).map_err(|_| "invalid status JSON")?;
    let converted = prolog(operation, input.as_bytes())?;
    let body = if header.fidelity == "L0" {
        format!(
            "0 {}",
            serde_json::to_string(input).map_err(|_| "invalid lossless input")?
        )
    } else {
        rendered_rows(&converted)?
    };
    wire_message(header, &body)
}

fn rendered_rows(rows: &Value) -> Result<String> {
    rows.as_array()
        .ok_or("invalid Prolog rows")?
        .iter()
        .map(|line| line.as_str().ok_or("invalid Prolog row"))
        .collect::<Result<Vec<_>>>()
        .map(|lines| lines.join("\n"))
}

fn wire_message(header: &Header<'_>, body: &str) -> Result<String> {
    let wire = format!("{}\n{body}\n", header.render());
    if wire.len() > MAX_INPUT {
        return Err("wire exceeds public input limit");
    }
    Ok(wire)
}

fn decode(input: &str, version: &str) -> Result<String> {
    let (header, body) = parse_wire(input)?;
    if header.version != version {
        return Err("?cb");
    }
    if header.fidelity == "L0" {
        let wrapped = body.strip_prefix("0 ").ok_or("missing lossless record")?;
        let original: String =
            serde_json::from_str(wrapped).map_err(|_| "invalid lossless record")?;
        serde_json::from_str::<Value>(&original).map_err(|_| "invalid status JSON")?;
        prolog("encode", original.as_bytes())?;
        return Ok(original);
    }
    if body.starts_with('^') {
        return Err("reference requires the retained base message");
    }
    let rows = parse_rows(body, 3, 4)?;
    let result = prolog(
        "decode",
        &serde_json::to_vec(&rows).map_err(|_| "invalid wire rows")?,
    )?;
    Ok(format!("{result}\n"))
}

fn parse_rows(body: &str, minimum: usize, maximum: usize) -> Result<Vec<&str>> {
    let rows: Vec<_> = body.split('\n').collect();
    if !(minimum..=maximum).contains(&rows.len())
        || rows
            .iter()
            .any(|row| row.is_empty() || row.len() > 64 || !row.is_ascii())
    {
        return Err("invalid wire statements");
    }
    Ok(rows)
}

fn encoder_header<'a>(version: &'a str, args: &'a [String]) -> Result<Header<'a>> {
    let mut header = Header {
        version,
        to: "cx",
        fidelity: "L1",
        persona: None,
    };
    let mut options = args.chunks_exact(2);
    for pair in &mut options {
        match pair[0].as_str() {
            "--to" => header.to = &pair[1],
            "--fidelity" => header.fidelity = &pair[1],
            "--persona" => header.persona = Some(&pair[1]),
            _ => return Err(USAGE),
        }
    }
    if !options.remainder().is_empty() {
        return Err(USAGE);
    }
    Ok(header)
}

fn read_input() -> Result<String> {
    let mut bytes = Vec::new();
    io::stdin()
        .lock()
        .take((MAX_INPUT + 1) as u64)
        .read_to_end(&mut bytes)
        .map_err(|_| "could not read input")?;
    if bytes.len() > MAX_INPUT {
        return Err("input exceeds public wire limit");
    }
    String::from_utf8(bytes).map_err(|_| "input is not UTF-8")
}

fn run(args: &[String]) -> Result<String> {
    let digest = hash(BOOK);
    let version = &digest[..4];
    match args {
        [command, rest @ ..] if command == "encode" => {
            encode(&read_input()?, &encoder_header(version, rest)?, "encode")
        }
        [command, rest @ ..] if command == "template" => {
            encode(&read_input()?, &encoder_header(version, rest)?, "template")
        }
        [command] if command == "decode" => decode(&read_input()?, version),
        [command] if command == "facts" => {
            let input = read_input()?;
            serde_json::from_str::<Value>(&input).map_err(|_| "invalid status JSON")?;
            let facts = prolog("facts", input.as_bytes())?;
            Ok(format!("{facts}\n"))
        }
        [command] if matches!(command.as_str(), "delta" | "resolve") => {
            delta::run(command, &read_input()?, version)
        }
        [command] if command == "version" => Ok(format!("{digest}\n")),
        [command, ..] if command == "prefix" => cache::run(args, None),
        [command, ..]
            if matches!(
                command.as_str(),
                "cache-request" | "cache-log" | "cache-call"
            ) =>
        {
            cache::run(args, Some(&read_input()?))
        }
        _ => Err(USAGE),
    }
}

fn main() -> ExitCode {
    match run(&std::env::args().skip(1).collect::<Vec<_>>()) {
        Ok(output) if io::stdout().write_all(output.as_bytes()).is_ok() => ExitCode::SUCCESS,
        Ok(_) => ExitCode::FAILURE,
        Err("?cb") => {
            println!("?cb");
            ExitCode::from(2)
        }
        Err(error) => {
            eprintln!("crow: {error}");
            ExitCode::FAILURE
        }
    }
}
