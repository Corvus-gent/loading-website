const panel=document.querySelector('[data-test]');
const id=panel.dataset.test, url='/api/kaoly-ballot?test='+id;
const fr=document.documentElement.lang==='fr';
const t=(f,e)=>fr?f:e;
const role=document.querySelector('#role'),msg=document.querySelector('#message');
const buttons=[...panel.querySelectorAll('button[data-vote]')];
const codeLabel=document.createElement('label');
codeLabel.textContent=t(' Code de Tom ',' Tom’s code ');
const code=document.createElement('input');
code.type='password';code.autocomplete='off';codeLabel.append(code);role.parentElement.after(codeLabel);
const read=k=>{try{return sessionStorage.getItem(k)||''}catch{return ''}};
const save=(k,v)=>{try{sessionStorage.setItem(k,v)}catch{}};
const invitation=new URLSearchParams(location.hash.slice(1)).get('tom');
if(invitation){save('kaoly-role','Tom');save('kaoly-tom',invitation);history.replaceState(null,'',location.pathname+location.search)}
role.value=read('kaoly-role');code.value=read('kaoly-tom');
function setRole(){codeLabel.hidden=role.value!=='Tom';save('kaoly-role',role.value)}
role.onchange=setRole;setRole();
let sending=false,revision=0;
function show(d){
  document.querySelector('#tally').textContent='A '+d.A+' · B '+d.B+' · '+t('Indécis ','Undecided ')+d.N+' · P(B > A) '+Math.round(100*d.p)+' %';
  const decision=document.querySelector('#decision');
  if(!d.winner){decision.textContent=t('Décision ouverte.','Decision open.');return}
  if(d.awaiting.length){decision.textContent=t('Étapes en attente · ','Earlier decisions pending · ')+d.awaiting.join(', ').toUpperCase();return}
  const choice=t('Choix actuel · ','Current choice · ')+d.winner.toUpperCase();
  decision.textContent=id==='ab4'?(d.winner==='B'?t('H4 retenu comme pièce événement.','H4 selected as the event piece.'):t('H4 reste une étude.','H4 remains a study.')):choice;
}
const unavailable=t('Votes indisponibles. Le bulletin A4 reste accessible.','Voting unavailable. The A4 ballot is available.');
async function refresh(){
  if(sending)return;
  const ticket=++revision;
  try{const r=await fetch(url);if(!r.ok)throw Error();const d=await r.json();if(ticket===revision)show(d)}
  catch{if(ticket===revision)document.querySelector('#tally').textContent=unavailable}
}
async function vote(choice){
  if(sending)return;
  if(!role.value){msg.textContent=t('Choisissez votre nom.','Choose your name.');role.focus();return}
  sending=true;revision++;buttons.forEach(b=>b.disabled=true);
  try{
    const r=await fetch(url,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({choice,role:role.value,code:role.value==='Tom'?code.value:undefined})});
    const d=await r.json();
    if(!r.ok){msg.textContent=d.error==='tom-code'?t('Vérifiez le code de Tom.','Check Tom’s code.'):unavailable;return}
    if(role.value==='Tom')save('kaoly-tom',code.value);
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.vote===choice)));
    msg.textContent=t('Vote enregistré.','Vote saved.');show(d);
  }catch{msg.textContent=unavailable}
  finally{sending=false;buttons.forEach(b=>b.disabled=false)}
}
buttons.forEach(b=>b.onclick=()=>vote(b.dataset.vote));
document.addEventListener('keydown',e=>{
  if(e.repeat||e.altKey||e.ctrlKey||e.metaKey||e.target.closest('input,textarea,select'))return;
  const choice={ArrowLeft:'A',ArrowRight:'B',ArrowDown:'N'}[e.key];if(choice){e.preventDefault();vote(choice)}
});
await refresh();
setInterval(()=>{if(!document.hidden)refresh()},15000);
