import { flight, flightScript } from './flight.js';

export const route = '/6/ml';

const styles = `
:root{color-scheme:dark;--ink:#120e17;--field:#1b1522;--line:#493a54;--text:#f7ecdf;--muted:#c8b9cc;--gold:#ffda92;--mono:ui-monospace,SFMono-Regular,Consolas,monospace;font:100%/1.6 system-ui,sans-serif}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--ink);color:var(--text);min-height:100vh}
main,header,footer{max-width:76rem;margin:auto;padding-inline:clamp(1.15rem,4vw,3rem)}header{display:flex;justify-content:space-between;align-items:center;gap:1rem;padding-block:1.2rem;border-bottom:1px solid var(--line);font:.875rem var(--mono);color:var(--muted)}
header strong{color:var(--text);letter-spacing:.13em}footer{padding-block:2rem;color:var(--muted);font:.875rem var(--mono)}
.hero{display:grid;grid-template-columns:repeat(12,minmax(0,1fr));align-items:center;isolation:isolate;padding-block:clamp(3rem,8vw,6.6rem) 2.8rem;min-height:26rem}.hero-copy{grid-column:1/-1;grid-row:1;z-index:1}.hero-copy .lead{max-width:52ch}.hero-copy .links{margin-bottom:0}
.eyebrow{color:var(--gold);font:.875rem/1.5 var(--mono);letter-spacing:.09em;text-transform:uppercase}
h1,h2,h3,p{margin:0 0 .75em}h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:clamp(3.2rem,7.3vw,6.9rem);line-height:.93;letter-spacing:-.065em;max-width:13ch;margin-bottom:.3em}h2{font-size:clamp(1.8rem,4vw,3.2rem);letter-spacing:-.038em;line-height:1.05}h3{font-size:1.06rem}.lead{max-width:63ch;color:var(--muted);font-size:clamp(1.02rem,1.7vw,1.15rem)}
a{color:var(--gold);text-underline-offset:.24em}a:focus-visible,button:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--gold);outline-offset:4px}
.research-board{margin-block:1.75rem;background:#110d16;border:1px solid var(--line);padding:.5rem clamp(.35rem,2vw,1.3rem) 1rem}
.board-scene{position:relative;isolation:isolate;width:100%;aspect-ratio:1.7;min-height:290px;max-width:66rem;margin:auto}
.board-squares{pointer-events:none;position:absolute;inset:0;filter:drop-shadow(0 11px #241a2d) drop-shadow(0 13px 10px #08060b)}
.board-squares i{position:absolute;left:var(--x);top:var(--y);width:11.4%;height:10.4%;transform:translate(-50%,-50%);background:#473952;clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}
.board-squares i.dark{background:#2b2235}
.board-cube,.board-crow{position:absolute;left:var(--x);top:var(--y);transform:translate(-50%,-68%);text-align:center}
.board-cube{display:grid;justify-items:center;min-width:44px;min-height:44px;text-decoration:none;color:var(--text);outline-offset:1px}
.blue{--cube:#84bee1}.violet{--cube:#b39ae7}.green{--cube:#91c8a9}.red{--cube:#ef938d}.amber{--cube:#efc480}
.cube-solid{position:relative;display:block;width:clamp(29px,6.4vw,82px);aspect-ratio:1;transition:transform .18s ease}
.cube-solid i{position:absolute;inset:0;background:var(--cube)}
.cube-solid i:nth-child(1){clip-path:polygon(50% 0,100% 25%,50% 50%,0 25%);filter:brightness(1.16)}
.cube-solid i:nth-child(2){clip-path:polygon(0 25%,50% 50%,50% 100%,0 75%);filter:brightness(.62)}
.cube-solid i:nth-child(3){clip-path:polygon(50% 50%,100% 25%,100% 75%,50% 100%);filter:brightness(.85)}
.board-cube:is(:hover,:focus-visible,.reachable) .cube-solid{transform:translateY(-7px);filter:drop-shadow(0 7px 10px var(--cube))}
.board-cube.visited .cube-name{color:var(--gold)}
.cube-name{font:clamp(.65rem,1.2vw,.875rem) var(--mono);padding:.13rem .28rem;background:#120e17;white-space:nowrap}
.board-crow{z-index:2;color:var(--gold);font:clamp(1.8rem,5vw,4.2rem)/1 Georgia,serif;text-shadow:0 4px #0b0810,0 0 1rem #aa7a43}
.board-controls{display:flex;align-items:center;gap:.8rem;flex-wrap:wrap}
.board-play{width:auto;min-height:44px;font:.875rem var(--mono)}.board-status{margin:0;color:var(--muted);font:.875rem var(--mono)}
@media(prefers-reduced-motion:reduce){.cube-solid{transition:none}}
.grid,.work{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1.5rem 2rem}.panel{padding-block:1.25rem;border-block-start:1px solid var(--line)}.panel h2{font-size:2rem}.panel p,details p,.work p{color:var(--muted)}.panel form{display:grid;gap:.65rem}label{font:.875rem var(--mono)}
input,button{padding:.75rem .9rem;border:1px solid var(--line);border-radius:.2rem;font:inherit;width:100%;min-width:0}input{background:var(--field);color:var(--text)}button{cursor:pointer;background:var(--gold);color:var(--ink);font-weight:700}header form button{width:auto;min-height:44px;font:.875rem var(--mono);padding:.4rem .65rem;background:transparent;color:var(--text)}
.notice{border-left:3px solid var(--gold);padding:.75rem 1rem;margin-bottom:1rem;background:var(--field)}
section.band{padding-block:3.1rem;border-top:1px solid var(--line)}details{border-block-end:1px solid var(--line);padding:.95rem 0}details summary{cursor:pointer;font-weight:650}details p{max-width:74ch;margin:.8rem 0 .5rem}.work article{padding-top:.75rem;border-top:1px solid var(--line)}.work h3{margin-bottom:.25rem}.links{display:flex;flex-wrap:wrap;gap:.5rem 1.3rem}
@media(max-width:40rem){.grid,.work{grid-template-columns:1fr}.hero{padding-block:3rem 2rem;min-height:0}.board-scene{aspect-ratio:1.15;min-height:275px}.cube-name{font-size:.63rem}.board-cube[href="#note-inference"] .cube-name{transform:translateX(-1.25rem)}.board-cube[href="#note-training"] .cube-name{transform:translateX(.5rem)}}
`;

export function page(body, signedIn = false) {
  const hasFlight = body.includes('<!-- flight -->');
  const content = hasFlight ? body.replace('<!-- flight -->', flight) : body;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="theme-color" content="#120e17"><title>F. Gabriel Van Langenhove A. × ML6</title><style>${styles}</style></head>
<body><header><strong>CORVUS / GENT</strong>${signedIn ? `<form method="post" action="${route}"><button name="action" value="logout">Sign out</button></form>` : '<span>ML6 portfolio</span>'}</header><main>${content}</main><footer>F. Gabriel Van Langenhove A. · Gent</footer>${hasFlight ? `<script>${flightScript}</script>` : ''}</body></html>`;
}

export function gate(notice = '') {
  return page(`<div class="hero"><div class="hero-copy"><p class="eyebrow">Prepared for ML6 Gent</p><h1>A note for ML6.</h1><p class="lead">F. Gabriel Van Langenhove A. · AI Forward Deployed Engineer</p></div></div>
${notice ? `<p class="notice" role="status">${notice}</p>` : ''}
<div class="grid"><section class="panel"><h2>Enter a code</h2><p>Use the access code Gabriel shared with you.</p><form method="post" action="${route}"><label for="code">Access code</label><input id="code" name="code" type="password" maxlength="128" required><button name="action" value="code">Open portfolio</button></form></section>
<section class="panel"><h2>Request access</h2><p>Use your ML6 work email for automatic access after verification. Other requests go to Gabriel.</p><form method="post" action="${route}"><label for="email">Work email</label><input id="email" name="email" type="email" autocomplete="email" maxlength="254" required><button name="action" value="email">Request access</button></form></section></div>`);
}

export function confirm(token) {
  return page(`<div class="hero"><div class="hero-copy"><p class="eyebrow">ML6 portfolio</p><h1>Confirm access.</h1><p class="lead">Open the portfolio using the verification link sent to your ML6 inbox.</p></div></div><section class="panel"><form method="post" action="${route}"><input type="hidden" name="token" value="${token}"><button name="action" value="confirm">Verify email and open portfolio</button></form></section>`);
}
