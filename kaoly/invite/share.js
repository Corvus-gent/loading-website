export function setShareFile(url, blob, basename="kaoly-invitation") {
  const download=document.querySelector("#download"), post=document.querySelector("#post"), status=document.querySelector("#status");
  const filename=basename+".gif";
  const makeFile=data=>new File([data],filename,{type:"image/gif"});
  let file=blob && typeof File==="function" ? makeFile(blob) : null;
  download.download=filename;
  download.href=url; download.hidden=false; post.disabled=false; status.textContent="";
  post.onclick=async()=>{
    if(navigator.share && navigator.canShare && typeof File==="function"){
      if(!file && navigator.canShare({files:[makeFile(new Blob(["GIF89a"], {type:"image/gif"}))]})){
        post.disabled=true;
        try{
          const response=await fetch(url,{cache:"force-cache"});
          if(!response.ok) throw new Error("GIF unavailable");
          file=makeFile(await response.blob());
        }catch{
          status.textContent="Télécharge le GIF, puis ajoute-le à ta publication LinkedIn.";
          return;
        }finally{post.disabled=false;}
        if(navigator.userActivation?.isActive===false){
          status.textContent="GIF prêt. Appuie à nouveau pour le partager.";
          return;
        }
      }
      if(file && navigator.canShare({files:[file]})){
        try{await navigator.share({files:[file],title:"KAOLY · Hackathon #001"});return;}
        catch(err){
          if(err.name==="AbortError")return;
          if(err.name==="NotAllowedError"){
            status.textContent="GIF prêt. Appuie à nouveau ou télécharge-le ci-dessus.";
            return;
          }
        }
      }
    }
    download.click(); window.open("https://www.linkedin.com/feed/?shareActive=true","_blank","noopener,noreferrer");
    status.textContent="Dans ta publication LinkedIn, ajoute le GIF téléchargé via Média, puis publie.";
  };
}
