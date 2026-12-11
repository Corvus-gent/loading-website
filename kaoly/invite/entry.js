if(document.documentElement.classList.contains("role-card")){
  const $=id=>document.getElementById(id);
  const judge=document.documentElement.classList.contains("judge");
  const basename=judge?"judge":"organiser";
  const asset=judge?"/kaoly/invite/judge.gif":"/kaoly/invite/organisers.gif";
  const poster=$("poster");
  poster.fetchPriority="high";
  poster.src=judge?"/kaoly/invite/judge-first.webp":"/kaoly/invite/organisers-first.webp";
  if(judge){
    poster.alt="Membre du jury · KAOLY Hackathon #001";
    $("animation").alt=poster.alt;
  }
  poster.hidden=false;
  $("guest").textContent=judge?"Membre du jury":"Tom";$("team").textContent=judge?"Jury · KAOLY #001":"Équipe · kaoly";$("team").hidden=false;
  $("status").textContent="";
  const {setShareFile}=await import("./share.js");
  setShareFile(asset,null,basename);
  await poster.decode().catch(()=>{});
  performance.mark("art-drawn");
  const motion=matchMedia("(prefers-reduced-motion: reduce)");
  function animate(){
    if(motion.matches){$("animation").hidden=true;return;}
    $("animation").src=asset;$("animation").hidden=false;
  }
  animate();motion.addEventListener("change",animate);
  if(navigator.canShare)fetch(asset,{cache:"force-cache"}).then(r=>r.ok?r.blob():null)
    .then(blob=>{if(blob)setShareFile(asset,blob,basename);}).catch(()=>{});
}else{
  await import("./view.js");
}
