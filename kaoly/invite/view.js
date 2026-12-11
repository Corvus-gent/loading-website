import { mountStamp, mountPostmark, exportPNG } from "./stamp.js";
import { mountParis } from "./paris.js";
const params = new URLSearchParams(location.search.replace(/\?team=/i, (match, offset) => offset ? "&team=" : match));
const clean = key => (params.get(key) || "").trim().replace(/\s+/gu," ").slice(0,40);
const rawName = clean("name");
const prenom = rawName.charAt(0).toLocaleUpperCase("fr") + rawName.slice(1);
const team = clean("team"), seed = team || prenom || "kaoly";
const $ = id => document.getElementById(id);
$("guest").textContent = prenom || "Kaoly Hackathon";
if(team){ $("team").textContent = "Équipe · " + team; $("team").hidden=false; }
const motion=matchMedia("(prefers-reduced-motion: reduce)");
const paris = mountParis($("paris"), $("art"));
let stamp;
function draw(){stamp?.destroy();stamp=mountStamp($("art"),{seed,side:0,reducedMotion:motion.matches || document.documentElement.dataset.limited === "true",onFrame:paris.redraw});}
motion.addEventListener?.("change",draw);
navigator.connection?.addEventListener?.("change",draw);
draw();
function fit(){
  const guest=$("guest"), word=document.querySelector(".word"), width=$("art").clientWidth;
  guest.style.fontSize=width*.09+"px";
  while(guest.scrollWidth>guest.clientWidth && parseFloat(guest.style.fontSize)>10) guest.style.fontSize=parseFloat(guest.style.fontSize)-.5+"px";
  guest.style.overflow=guest.scrollWidth>guest.clientWidth?"hidden":"visible";
  word.style.transform="scaleX("+(width*.88/word.offsetWidth)+")";
  mountPostmark($("postmark"),{seed});
}
if (typeof ResizeObserver === "function") new ResizeObserver(fit).observe($("art"));
else window.addEventListener("resize",fit);
document.fonts.ready.then(fit);

async function makeGIF(){
  const poster=await createImageBitmap(await exportPNG({prenom,seed,side:0,rsvpConfirmed:true},{scale:2}));
  const worker=new Worker(new URL("./gif-worker.js",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    worker.onmessage=({data})=>{worker.terminate();data.error?reject(new Error(data.error)):resolve(new Blob([data],{type:"image/gif"}));};
    worker.onerror=e=>{worker.terminate();reject(e);};
    worker.postMessage({poster,seed,team},[poster]);
  });
}
import {setShareFile} from "./share.js";
async function prepare(){
  const blob=await makeGIF();
  const url=URL.createObjectURL(blob);
  function showAnimation() {
    const allowed = !motion.matches && document.documentElement.dataset.limited !== "true";
    if (allowed && !$("animation").src) $("animation").src = url;
    $("animation").hidden = !allowed;
  }
  showAnimation();
  motion.addEventListener?.("change", showAnimation);
  navigator.connection?.addEventListener?.("change", showAnimation);
  setShareFile(url,blob);
}
function useSelectionCard() {
  setShareFile("/kaoly/invite/approved.gif",null,"approved");
  $("download").textContent="Télécharger le GIF de sélection ↓";
  $("status").textContent="Ta carte personnalisée est visible ici. Le GIF à partager est la carte de sélection KAOLY.";
}
if (typeof Worker === "function" && typeof OffscreenCanvas === "function" && typeof createImageBitmap === "function") {
  prepare().catch(useSelectionCard);
} else {
  useSelectionCard();
}
