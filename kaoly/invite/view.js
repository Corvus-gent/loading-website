import { mountStamp, mountPostmark, exportPNG } from "./stamp.js";
const params = new URLSearchParams(location.search.replace(/\?team=/i, (match, offset) => offset ? "&team=" : match));
const clean = key => (params.get(key) || "").trim().replace(/\s+/gu," ").slice(0,40);
const rawName = clean("name");
const prenom = rawName.charAt(0).toLocaleUpperCase("fr") + rawName.slice(1);
const team = clean("team"), seed = team || prenom || "kaoly";
const $ = id => document.getElementById(id);
$("guest").textContent = prenom || "Kaoly Hackathon";
if(team){ $("team").textContent = "Équipe · " + team; $("team").hidden=false; }
const motion=matchMedia("(prefers-reduced-motion: reduce)");
let stamp;
function draw(){stamp?.destroy();stamp=mountStamp($("art"),{seed,side:0,reducedMotion:motion.matches});}
motion.addEventListener("change",draw);
draw();
function fit(){
  const guest=$("guest"), word=document.querySelector(".word"), width=$("art").clientWidth;
  guest.style.fontSize=width*.09+"px";
  while(guest.scrollWidth>guest.clientWidth && parseFloat(guest.style.fontSize)>10) guest.style.fontSize=parseFloat(guest.style.fontSize)-.5+"px";
  guest.style.overflow=guest.scrollWidth>guest.clientWidth?"hidden":"visible";
  word.style.transform="scaleX("+(width*.88/word.offsetWidth)+")";
  mountPostmark($("postmark"),{seed});
}
new ResizeObserver(fit).observe($("art"));document.fonts.ready.then(fit);
$("download").hidden=false;
$("download").addEventListener("click",async()=>{
  $("download").disabled=true;
  try {
    const blob=await exportPNG({prenom,seed,side:0,rsvpConfirmed:true});
    const url=URL.createObjectURL(blob), a=document.createElement("a");
    a.href=url;a.download="kaoly-invitation.png";a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  } catch { $("status").textContent="Le téléchargement a échoué. Réessaie."; }
  finally { $("download").disabled=false; }
});
