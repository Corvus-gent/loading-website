if(document.documentElement.classList.contains("organiser")){
  const $=id=>document.getElementById(id);
  const asset="/kaoly/invite/organisers.gif";
  const poster=$("poster");
  poster.fetchPriority="high";
  poster.src="/kaoly/invite/organisers-first.webp";
  poster.hidden=false;
  $("guest").textContent="Tom";$("team").textContent="Équipe · kaoly";$("team").hidden=false;
  $("status").textContent="";
  const {setShareFile}=await import("./share.js");
  setShareFile(asset,null,"organiser");
  await poster.decode().catch(()=>{});
  performance.mark("art-drawn");
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  function animate(){
    if(motion.matches){$("animation").hidden=true;return;}
    $("animation").src=asset;$("animation").hidden=false;
  }
  animate();motion.addEventListener("change",animate);
  if(navigator.canShare)fetch(asset,{cache:"force-cache"}).then(r=>r.ok?r.blob():null)
    .then(blob=>{if(blob)setShareFile(asset,blob,"organiser");}).catch(()=>{});
}else{
  await import("./view.js");
}
