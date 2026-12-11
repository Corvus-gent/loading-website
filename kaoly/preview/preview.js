const controls=document.querySelector("#controls");
document.querySelector("#ranking details").addEventListener("toggle",async function(){
  if(!this.open || controls.children.length)return;
  try {
    const response=await fetch("/kaoly/preview/ranking.json");
    if(!response.ok)return;
    const data=await response.json();
    for(const c of data.controls){
      const li=document.createElement("li"),title=document.createElement("b"),text=document.createElement("p");
      title.textContent=c.title+" · "+c.state;text.textContent=c.criterion+" "+c.detail;
      li.append(title,text);controls.append(li);
    }
  } catch { /* The adjacent plain-text edition remains available. */ }
});
const links=()=>Array.from(document.querySelectorAll("a[href],summary,video")).filter(e=>e.getClientRects().length);
function move(dir){const all=links(),at=all.indexOf(document.activeElement);all[(at+dir+all.length)%all.length]?.focus();}
addEventListener("keydown",event=>{
  if(event.altKey || event.ctrlKey || event.metaKey || event.target.closest("video,input,textarea,select") || event.target.isContentEditable)return;
  if(["ArrowDown","ArrowUp","j","k"].includes(event.key)){event.preventDefault();move(["ArrowDown","j"].includes(event.key)?1:-1);}
});
let active=false,held=false;
function poll(){
  const pad=Array.from(navigator.getGamepads()).find(Boolean);
  if(!pad){active=false;held=false;return;}
  const pressed=i=>pad.buttons[i]?.pressed;
  const down=pressed(13)||pressed(15),up=pressed(12)||pressed(14),select=pressed(0);
  if(!held){if(down||up)move(down?1:-1);else if(select && links().includes(document.activeElement))document.activeElement.click();}
  held=Boolean(down||up||select);
  if(document.hidden){active=false;return;}requestAnimationFrame(poll);
}
function start(){if(!active&&!document.hidden&&navigator.getGamepads){active=true;requestAnimationFrame(poll);}}
addEventListener("gamepadconnected",start);document.addEventListener("visibilitychange",start);
