async function attachment(url,name,type) {
  const res=await fetch(url);
  if(!res.ok) throw Error('Download failed');
  const bytes=new Uint8Array(await res.arrayBuffer());
  let raw='';
  for(const byte of bytes) raw+=String.fromCharCode(byte);
  const encoded=btoa(raw).match(/.{1,76}/g).join('\r\n');
  return ['Content-Type: '+type,'Content-Disposition: attachment; filename="'+name+'"','Content-Transfer-Encoding: base64','',encoded].join('\r\n');
}
document.addEventListener('click',async event=>{
  const button=event.target.closest('button[data-file]');
  if(!button)return;
  button.disabled=true;
  const name='kaoly-'+button.dataset.file;
  try {
    const files=await Promise.all([attachment('/merch/designs/'+button.dataset.file+'.svg',name+'.svg','image/svg+xml'),attachment(button.dataset.preview,name+'.webp','image/webp')]);
    const boundary='kaoly_'+crypto.randomUUID();
    const lines=['X-Unsent: 1','Subject: KAOLY design - '+name,'MIME-Version: 1.0','Content-Type: multipart/mixed; boundary="'+boundary+'"','','--'+boundary,'Content-Type: text/plain; charset=UTF-8','','Attached are the artwork and garment preview.'];
    for(const file of files) lines.push('--'+boundary,file);
    lines.push('--'+boundary+'--','');
    const url=URL.createObjectURL(new Blob([lines.join('\r\n')],{type:'message/rfc822'}));
    const a=document.createElement('a');a.href=url;a.download=name+'.eml';a.click();setTimeout(()=>URL.revokeObjectURL(url),60000);
  } catch {alert('Could not prepare the email. Download the two files and attach them in your mail app.');}
  finally {button.disabled=false;}
});
