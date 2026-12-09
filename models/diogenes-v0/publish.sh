#!/usr/bin/env bash
# Publish to ollama.com. Needs the Ollama app, a signed-in ollama.com account and its public key added there.
# Usage: OLLAMA_USER=<your ollama.com name> ./publish.sh
set -euo pipefail
cd "$(dirname "$0")"
ollama create "${OLLAMA_USER:?set OLLAMA_USER}/diogenes:v0" -f Modelfile
ollama cp "$OLLAMA_USER/diogenes:v0" "$OLLAMA_USER/diogenes:latest"
ollama push "$OLLAMA_USER/diogenes:v0"
ollama push "$OLLAMA_USER/diogenes:latest"
echo "Live: ollama run $OLLAMA_USER/diogenes"
