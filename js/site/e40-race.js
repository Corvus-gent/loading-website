const button = document.querySelector('#race-button');
const display = document.querySelector('#race-road');
let ticket, timer, busy=false;
async function act(action) {
  if (busy) return;
  busy = true;
  clearTimeout(timer);
  try {
    const response = await fetch('/api/e40-race',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action,ticket})});
    if (!response.ok) throw Error(response.status===409?'Room full or session expired.':'Race unavailable.');
    const state = await response.json();
    ticket = state.ticket;
    display.textContent = state.cars.map(car => (car.id===state.self?'YOU':car.id.slice(0,6))+' | '+(car.lane===2?'[BYD] |      ':'      | [BYD]')).join('\n') +
      (state.winner?'\nWinner: '+(state.winner===state.self?'YOU':state.winner.slice(0,6)):'');
    button.textContent = 'Move left · Space / tap';
    timer = setTimeout(()=>act('poll'),state.tick);
  } catch(error) {
    display.textContent = error.message;
    ticket=null;
    button.textContent='Join race';
  } finally {busy=false;}
}
button.onclick=()=>act(ticket?'steer':'join');
document.addEventListener('keydown',e=>{
  if (ticket && e.code==='Space' && !e.repeat && !e.target.closest('input,textarea,button,summary,a,[contenteditable]')) {e.preventDefault();act('steer');}
});
