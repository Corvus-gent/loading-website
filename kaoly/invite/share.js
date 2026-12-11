export function setShareFile(url,blob,basename="kaoly-invitation"){
  const download=document.querySelector("#download"), post=document.querySelector("#post"), status=document.querySelector("#status");
  download.download = `${basename}.gif`;
  const file=blob?new File([blob],download.download,{type:"image/gif"}):null;
  download.href=url;download.hidden=false;post.disabled=false;status.textContent="";
  post.onclick=async()=>{
    if(file && navigator.canShare?.({files:[file]})){
      try{await navigator.share({files:[file],title:"KAOLY · Hackathon #001"});return;}
      catch(e){if(e.name==="AbortError")return;}
    }
    download.click();window.open("https://www.linkedin.com/feed/?shareActive=true","_blank","noopener,noreferrer");
    status.textContent="Dans ta publication LinkedIn, ajoute le GIF téléchargé via Média, puis publie.";
  };
}
