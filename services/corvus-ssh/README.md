Run from the repository root with a billing-enabled Fly organisation, an organisation deployment token in FLY_API_TOKEN and permission to edit DNS for os.corvus.gent. The host needs one machine. Choose the app name available in your organisation and keep it consistent with the config.

    fly apps create corvus-os-ssh --org "$FLY_ORG"
    fly ips allocate-v4 --app corvus-os-ssh
    fly ips allocate-v6 --app corvus-os-ssh
    ssh-keygen -q -t ed25519 -N '' -f /tmp/corvus-os-host
    node -e 'const fs=require("node:fs"); process.stdout.write("SSH_HOST_KEY="+fs.readFileSync("/tmp/corvus-os-host","utf8").trimEnd().replaceAll("\n","\\n")+"\n")' | fly secrets import --stage --app corvus-os-ssh
    fly deploy --config services/corvus-ssh/fly.toml --ha=false
    fly ips list --app corvus-os-ssh

Securely retain the host key for identity continuity. Set A and AAAA records for os.corvus.gent to the allocated addresses using the authoritative DNS provider's CLI. Validate with an ordinary OpenSSH client. The proxy supplies the originating address to the private SSH listener. Commands and arguments exist only in the session; Diogenes forwards an explicitly submitted question to the existing Flyweight inference API.
