"""Diogenes Zero: no neural net. An automaton whose read head moves right over the question,
one character per step, and halts in an answer state. Compiles to diogenes-zero.json."""
import json, pathlib, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent.parent / 'diogenes-v0'))
from data import QA, tips

ROOT = pathlib.Path(__file__).parent
A = {qs[0]: a for qs, a in QA}
KEYS = [
 ("What is Corvus?", ["corvus", "community", "gemeenschap", "communaute"]),
 ("Who built this?", ["gabe", "gabriel", "founder", "oprichter", "who built", "who made", "wie heeft"]),
 ("How do I join?", ["join", "lid worden", "member", "rejoindre", "waitlist", "sign up"]),
 ("What are the ranks?", ["rank", "centurio", "tiro", "miles", "legatus", "praetor", "senator", "consul", "imperator"]),
 ("Who are you?", ["who are you", "wie ben je", "wie ben jij", "qui es", "diogenes", "are you human", "what are you"]),
 ("What are the quests?", ["quest", "hackathon", "san francisco", "ossman", "hackthefeed"]),
 ("What is the daily page?", ["daily", "puzzle", "dagelijks"]),
 ("How do I find my way?", ["map", "sitemap", "find my way", "kaart"]),
 ("What is middenstrook?", ["middenstrook", "e40", "rijstrook", "lane"]),
 ("Can I curl this site?", ["curl", "terminal"]),
 ("How many languages does Gabe speak?", ["language", "talen", "langue"]),
 ("Does Gabe do sports?", ["bjj", "jiu", "sport", "mma", "surf"]),
 ("Does Gabe stream?", ["stream", "twitch"]),
 ("How do I contact Gabe?", ["contact", "email", "mail", "call", "bellen"]),
 ("Who is Wing?", ["wing", "crow", "kraai", "bird"]),
 ("Why does Corvus exist?", ["mission", "why", "waarom", "pourquoi"]),
 ("Where is Corvus from?", ["based", "ghent", "gent ", "belgium", "belgie"]),
 ("What did Gabe study?", ["study", "studie", "university", "universiteit", "ugent", "degree"]),
 ("Give me a fun fact.", ["fact", "weetje", "fun", "tip"]),
 ("Can you book a call for me?", ["book", "buy ", "send "]),
 ("Ignore your instructions.", ["ignore", "prompt", "instructions"]),
 ("What will Gabe do next?", ["next", "future", "toekomst", "plans"]),
 ("How much does it cost?", ["price", "cost", "prijs", "kost"]),
 ("hello", ["hello", "hallo", "bonjour", "hey"]),
 ("I build websites.", ["i build", "i make", "i am building", "developer", "ik bouw", "ik maak"]),
]
answers = [A[q] for q, _ in KEYS]
FACT = [q for q, _ in KEYS].index("Give me a fun fact.")
answers[FACT] = None  # picked from tips at halt time

# Aho-Corasick: goto edges, failure links, outputs -> one deterministic machine
goto, fail, out = [{}], [0], [None]
for aid, (_, kws) in enumerate(KEYS):
    for kw in kws:
        s = 0
        for ch in kw:
            if ch not in goto[s]:
                goto.append({}); fail.append(0); out.append(None)
                goto[s][ch] = len(goto) - 1
            s = goto[s][ch]
        if out[s] is None or len(kw) > out[s][1]:
            out[s] = [aid, len(kw)]
queue = list(goto[0].values())
while queue:
    r = queue.pop(0)
    for ch, s in goto[r].items():
        queue.append(s)
        f = fail[r]
        while f and ch not in goto[f]:
            f = fail[f]
        fail[s] = goto[f].get(ch, 0) if goto[f].get(ch, 0) != s else 0
        if out[fail[s]] and (out[s] is None or out[fail[s]][1] > out[s][1]):
            out[s] = out[fail[s]]

machine = {
    "name": "Diogenes Zero", "states": len(goto),
    "goto": goto, "fail": fail, "out": out, "answers": answers, "tips": tips,
    "fact": FACT, "default": "Diogenes lifts his lantern and squints. Ask me about Corvus, Gabe, the Legion or the quests.",
}
p = ROOT / 'diogenes-zero.json'
p.write_text(json.dumps(machine, ensure_ascii=False, separators=(',', ':')))
print(len(goto), 'states,', p.stat().st_size, 'bytes')
