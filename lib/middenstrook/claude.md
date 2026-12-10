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

## Volgende visuele iteratie

Open `public/middenstrook.html#black-box`. De buitenkant is één gesloten terminalregel. Binnenin lees je eerst het budget, daarna de route van een vraag en tot slot de twee animatieroutes. Gebruik de cyaan hoofdlijn en magenta vertakkingen als legenda. Een mogelijke volgende stap is het pad van het laatste antwoord laten oplichten op basis van het ontvangen veld `mode`.

Gebruik `api/diogenes.js` als bron voor limieten, `vercel.json` voor de regio en het GIF-bestand voor de byteclaim. Vermeld GPU, quantisatie of parameteraantal alleen wanneer het gekozen model die cijfers documenteert. Test het dossier met toetsenbord en op 320 px. Openen moet werken zonder een modelcall, extra diagramlibrary of meetevent.

### Crow Code meten

Flyweight v1 gebruikt het bestaande Crow Code-symbool 问 met zes lokale onderwerpen. De browser comprimeert exact herkende vragen, de server voert de bijbehorende opvraagtaak uit en geeft een antwoord in het Engels of Nederlands. Vrije tekst volgt de bestaande chatroute. De decoder staat in JavaScript en verbruikt geen modelcontext. Historische codes worden vóór een later modelverzoek weer uitgeschreven.

Reproduceer met `cd tools/crow-bench && npm ci && npm run bench`. Het rapport staat in `public/middenstrook-crow-benchmark.json`. Vergelijk oude fallback, nieuwe dispatcher met gewone tekst en dezelfde dispatcher met Crow Code. Meet bij toekomstige LLM-tests ook provider-usage en antwoordkwaliteit op ongeziene vragen. De huidige benchmark gebruikt geen model.
