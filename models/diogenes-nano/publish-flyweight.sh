#!/usr/bin/env bash
# Publish Diogenes Flyweight v0 (English, 107K parameters, 125 KB) to ollama.com.
# Usage: OLLAMA_USER=<your ollama.com name> ./publish-flyweight.sh
set -euo pipefail
cd "$(dirname "$0")"
M="${OLLAMA_USER:?set OLLAMA_USER}/diogenes-flyweight"
ollama create "$M:v0" -f Modelfile.en
ollama push "$M:v0"
ollama cp "$M:v0" "$M:latest"
ollama push "$M:latest"
echo "Live: ollama run $M"
