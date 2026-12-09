FROM ./diogenes-nano-nl.gguf

TEMPLATE """<|user|>
{{ .Prompt }}
<|assistant|>
"""

PARAMETER stop "<|user|>"
PARAMETER stop "</s>"
PARAMETER num_ctx 256
PARAMETER num_predict 256
PARAMETER temperature 0.7
PARAMETER top_p 0.9

LICENSE """Diogenes Nano (nl) by Gabriel Van Langenhove (Corvus, corvus.gent). Trained from scratch on public corvus.gent facts only. All rights reserved unless stated otherwise."""
