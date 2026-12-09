# Middenstrook · tools voor Claude

| Taak | Vandaag | Mogelijke uitbreiding |
|---|---|---|
| Animatie | Node.js deelt 69 ANSI-frames tussen GIF en curl | Houd één storyboard voor alle renderers |
| GIF | Pillow tekent, Python en Rust vergelijken LZW-uitvoer | Gebruik Criterion bij wijzigingen aan de Rust-hotspot |
| Cachemeting | PostHog EU vergelijkt 90% warm met 10% controle | Vergelijk hitpercentage én mediane laadtijd in HogQL |
| Chat | De browser stuurt maximaal vier berichten naar `POST /api/diogenes`. De server gebruikt de bestaande persona, Redis-limieten en OpenAI-configuratie | Evalueer Ollama lokaal op dezelfde vragen voordat je een provider toevoegt |
| Verificatie | Playwright, GIF-decodetest, Vercel | Test een echt antwoord, scripted fallback en HTTP 429 |

**Flyweight** is de naam van dit chatprofiel. Zonder ingestelde modelnaam of werkende sleutel geeft JavaScript op Vercel een scripted antwoord. Voor inference gebruikt de server een expliciet ingestelde `DIOGENES_FLYWEIGHT_MODEL` met OpenAI Chat Completions en `max_completion_tokens`. Kies een model dat deze parameter ondersteunt. Redis begrenst deze variant tot 50 providerpogingen per 24 uur, elk met maximaal 96 completiontokens. Bij een limiet of providerfout is er een fallback. Rust comprimeert de GIF tijdens de build.

Start met `npm run build:middenstrook-gif` en `npm run test:diogenes`. Controleer op productie het veld `mode` van een chatantwoord. Alleen `llm` bevestigt modelinference. Houd prompts en antwoorden buiten PostHog en de assetcache.
