const coordinates = [
  ['data', 'Data', 1, 0, 'amber'],
  ['tokens', 'Tokens', 2, 2, 'blue'],
  ['transformer', 'Transformer', 4, 1, 'violet'],
  ['attention', 'Attention', 6, 2, 'red'],
  ['context', 'Context', 5, 4, 'green'],
  ['training', 'Training', 3, 5, 'amber'],
  ['alignment', 'Alignment', 1, 4, 'violet'],
  ['inference', 'Inference', 2, 6, 'blue'],
  ['eval', 'Eval &amp; release', 4, 7, 'green'],
];

function point(x, y) {
  return `--x:${50 + (x - y) * 5.625}%;--y:${8 + (x + y) * 5.1}%`;
}

const squares = Array.from({ length: 64 }, (_, i) => {
  const x = i % 8;
  const y = Math.floor(i / 8);
  return `<i class="${(x + y) % 2 ? 'dark' : ''}" style="${point(x, y)}"></i>`;
}).join('');

export const flight = `<div class="research-board">
  <div class="board-scene">
    <div class="board-squares" aria-hidden="true">${squares}</div>
    <span class="board-crow" aria-hidden="true" style="${point(0, 2)}">♞</span>
    ${coordinates.map(([id, name, x, y, color]) => `<a class="board-cube ${color}" href="#note-${id}" data-x="${x}" data-y="${y}" style="${point(x, y)};z-index:${x + y + 2}"><span class="cube-solid" aria-hidden="true"><i></i><i></i><i></i></span><span class="cube-name">${name}</span></a>`).join('')}
  </div>
  <div class="board-controls" hidden>
    <button type="button" class="board-play" aria-pressed="false">Play knight’s tour</button>
    <p class="board-status" aria-live="polite"></p>
  </div>
</div>`;

function wireBoard() {
  const board = document.querySelector('.research-board');
  const notes = document.querySelector('#research-notes');
  if (!board || !notes) return;
  const cubes = [...board.querySelectorAll('.board-cube')];
  const knight = board.querySelector('.board-crow');
  const play = board.querySelector('.board-play');
  const status = board.querySelector('.board-status');
  const visited = new Set();
  let active = false;
  let x = 0;
  let y = 2;

  function moveKnight(nextX, nextY) {
    x = nextX;
    y = nextY;
    knight.style.setProperty('--x', 50 + (x - y) * 5.625 + '%');
    knight.style.setProperty('--y', 8 + (x + y) * 5.1 + '%');
    knight.style.zIndex = x + y + 3;
  }

  function isMove(cube) {
    return Math.abs(x - Number(cube.dataset.x)) * Math.abs(y - Number(cube.dataset.y)) === 2;
  }

  function markMoves() {
    cubes.forEach(cube => cube.classList.toggle('reachable', active && isMove(cube)));
  }

  function openNote(cube) {
    const note = document.querySelector(cube.hash);
    if (!note) return;
    if (!active) {
      note.open = true;
      note.querySelector('summary').focus();
      return;
    }
    if (!isMove(cube)) {
      status.textContent = 'A knight moves two squares, then one across.';
      return;
    }
    moveKnight(Number(cube.dataset.x), Number(cube.dataset.y));
    visited.add(cube);
    cube.classList.add('visited');
    note.open = true;
    const complete = visited.size === cubes.length;
    status.textContent = visited.size + ' / ' + cubes.length + ' cubes' + (complete ? ' · Tour complete' : '');
    if (complete) {
      active = false;
      play.setAttribute('aria-pressed', 'false');
      play.textContent = 'Play again';
    }
    markMoves();
  }

  for (const cube of cubes) {
    cube.addEventListener('click', event => {
      event.preventDefault();
      openNote(cube);
    });
  }

  play.addEventListener('click', () => {
    active = !active;
    play.setAttribute('aria-pressed', String(active));
    play.textContent = active ? 'End tour' : 'Play knight’s tour';
    visited.clear();
    cubes.forEach(cube => cube.classList.remove('visited'));
    moveKnight(0, 2);
    markMoves();
    status.textContent = active ? 'Pick a lit cube.' : '';
  });

  board.querySelector('.board-controls').hidden = false;
}

export const flightScript = '(' + wireBoard.toString() + ')();';
