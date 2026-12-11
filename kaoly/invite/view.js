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

async function makeGIF(){
  const poster=await createImageBitmap(await exportPNG({prenom,seed,side:0,rsvpConfirmed:true}));
  const worker=new Worker(new URL("./gif-worker.js",import.meta.url),{type:"module"});
  return new Promise((resolve,reject)=>{
    worker.onmessage=({data})=>{worker.terminate();data.error?reject(new Error(data.error)):resolve(new Blob([data],{type:"image/gif"}));};
    worker.onerror=e=>{worker.terminate();reject(e);};
    worker.postMessage({poster,seed,team},[poster]);
  });
}
let gifFile;
const tomAsset="/kaoly/invite/organisers.gif";
async function prepare(){
  let blob;
  if(prenom==="Tom" && team==="kaoly"){
    if(!motion.matches){$("animation").src=tomAsset;$("animation").hidden=false;}
    const response=await fetch(tomAsset,{cache:"force-cache"});
    if(response.ok && response.headers.get("content-type")?.includes("image/gif"))blob=await response.blob();
  }
  blob ||= await makeGIF();
  gifFile=new File([blob],"kaoly-invitation.gif",{type:"image/gif"});
  const url=URL.createObjectURL(gifFile);
  if(!$("animation").hasAttribute("src")) $("animation").src=url;
  $("animation").hidden=false;
  $("download").href=url;$("download").hidden=false;$("post").disabled=false;$("status").textContent="";
}
prepare().catch(()=>{$("status").textContent="Le GIF n’a pas pu être préparé. Recharge cette page pour réessayer.";});
$("post").addEventListener("click",async()=>{
  if(navigator.canShare?.({files:[gifFile]})){
    try {await navigator.share({files:[gifFile],title:"KAOLY · Hackathon #001"});return;}
    catch(e){if(e.name==="AbortError")return;}
  }
  $("download").click();
  window.open("https://www.linkedin.com/feed/?shareActive=true","_blank","noopener,noreferrer");
  $("status").textContent="Dans ta publication LinkedIn, ajoute le GIF téléchargé via Média, puis publie.";
});
