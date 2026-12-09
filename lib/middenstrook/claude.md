# Middenstrook · tools voor Claude

| Taak | Vandaag | Mogelijke uitbreiding |
|---|---|---|
| Animatie | Node.js deelt 69 ANSI-frames tussen GIF en curl | Houd één storyboard voor alle renderers |
| GIF | Pillow tekent, Python en Rust vergelijken LZW-uitvoer | Gebruik Criterion bij wijzigingen aan de Rust-hotspot |
| Cachemeting | PostHog EU vergelijkt 90% warm met 10% controle | Vergelijk hitpercentage én mediane laadtijd in HogQL |
| Chat | De browser stuurt maximaal tien berichten naar `POST /api/diogenes`. De server gebruikt de bestaande persona, Redis-limieten en OpenAI-configuratie | Evalueer Ollama lokaal op dezelfde vragen voordat je een provider toevoegt |
| Verificatie | Playwright, GIF-decodetest, Vercel | Test een echt antwoord, scripted fallback en HTTP 429 |

Start met `npm run build:middenstrook-gif` en `npm run test:diogenes`. Controleer op productie het veld `mode` van een chatantwoord. Alleen `llm` bevestigt modelinference. Houd prompts en antwoorden buiten PostHog en de assetcache.
