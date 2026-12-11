from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED
root = Path(__file__).resolve().parents[2]
src = root / 'kaoly/preview'
with ZipFile(src / 'travel.zip', 'w', compression=ZIP_DEFLATED) as z:
    for name in ['organisers.mp4', 'organisers.gif', 'poster.webp', 'ranking.txt', 'ranking.json', 'preview.css']:
        z.write(src/name, name)
    z.writestr('index.html', '''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>KAOLY offline kit</title><link rel="stylesheet" href="preview.css"><main><h1>KAOLY Hackathon</h1><p>19 December 2026 · Albert School, 18 rue de Paradis, Paris</p><video controls playsinline width="540" height="675" poster="poster.webp" src="organisers.mp4"></video><p><a href="organisers.gif">Animated GIF</a> · <a href="ranking.txt">Release evidence</a></p><p>When connected: <a href="https://luma.com/2iwa7ioo">confirm on Luma</a>.</p></main></html>''')
