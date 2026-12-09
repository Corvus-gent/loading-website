#!/usr/bin/env bash
# Publish every language of Diogenes Nano as tags of one Ollama model.
# Needs the Ollama app, signed in to ollama.com with its public key added there.
# Usage: OLLAMA_USER=<your ollama.com name> ./publish.sh
set -euo pipefail
cd "$(dirname "$0")"
M="${OLLAMA_USER:?set OLLAMA_USER}/diogenes-nano"
for l in en nl crow; do
  ollama create "$M:$l" -f "Modelfile.$l"
  ollama push "$M:$l"
done
ollama cp "$M:en" "$M:latest" && ollama push "$M:latest"
echo "Live: ollama run $M:en | :nl | :crow"
