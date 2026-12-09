export const columns = 78;
export const rows = 23;
export const fps = 12;
export const stripColors = frame => frame.replace(/\x1b\[[\d;]*m/g, '');

const ink = {
  dim: 90, red: 91, green: 92, amber: 93, blue: 94,
  pink: 95, cyan: 96, white: 97,
};
const ansi = color => `\x1b[${ink[color]}m`;
const width = char => /[\u4e00-\u9fff]/u.test(char) ? 2 : 1;

function grid() {
  const cells = Array.from({ length: rows }, () =>
    Array.from({ length: columns }, () => [' ', 'green']));
  function put(x, y, text, color = 'green') {
    for (const char of text) {
      const advance = width(char);
      if (y < 0 || y >= rows || x < 0 || x + advance > columns) {
        throw new RangeError(`Off screen at ${x},${y}: ${text}`);
      }
      cells[y][x] = [char, color];
      if (advance === 2) cells[y][x + 1] = ['', color];
      x += advance;
    }
  }
  return {
    put,
    center(y, text, color) {
      put(Math.floor((columns - [...text].reduce((sum, char) => sum + width(char), 0)) / 2), y, text, color);
    },
    finish() {
      return cells.map(row => {
        let color;
        let line = '';
        for (const [char, next] of row) {
          if (char === ' ' || !char) {
            line += char;
            continue;
          }
          if (color !== next) line += ansi(next);
          color = next;
          line += char;
        }
        return line + '\x1b[0m';
      }).join('\n');
    },
  };
}

function shell(screen, stage) {
  const { put } = screen;
  put(0, 0, '+' + '='.repeat(76) + '+', 'cyan');
  put(2, 1, 'CORVUS SYSTEMS  //  E40 NIGHT RUN', 'green');
  put(57, 1, stage, 'pink');
  put(0, 2, '+' + '-'.repeat(76) + '+', 'cyan');
  put(0, 20, '+' + '-'.repeat(76) + '+', 'cyan');
  put(0, 22, '+' + '='.repeat(76) + '+', 'cyan');
}

function boot(tick) {
  const screen = grid();
  shell(screen, 'SYSTEM BOOT');
  screen.put(8, 6, '> loading E40_AFFLIGEM_GENT.exe ... OK'.slice(0, tick * 6));
  screen.put(8, 8, '> driver: GABE ... OK'.slice(0, Math.max(0, (tick - 6) * 7)));
  if (tick >= 10) screen.center(12, '中间车道 MIDDENSTROOK', 'pink');
  if (tick >= 11 && (tick < 14 || tick >= 16)) screen.center(15, '>>  READY? GO!  <<', 'white');
  screen.center(21, 'AFFLIGEM  /  E40  /  GENT', 'cyan');
  return screen.finish();
}

const sedan = [
  '     ___________     ',
  '  __/___________\\__  ',
  ' /__|           |__\\ ',
  '|[==]---[GABE]---[==]|',
  ' \\_________________/ ',
  '   |_|           |_| ',
];

function drive(tick) {
  const screen = grid();
  const { put, center } = screen;
  const onRamp = tick < 11;
  const changing = tick >= 18 && tick < 36;
  const complete = tick >= 36;
  const flash = changing && Math.floor((tick - 18) / 4) % 2 === 0;
  const progress = Math.min(1, Math.max(0, (tick - 19) / 16));
  const laneOffset = 14 * (1 - progress * progress * (3 - 2 * progress));
  const carX = Math.round(28 + laneOffset + (onRamp ? 8 * (1 - tick / 10) : 0));
  const km = 32 - Math.floor(tick / 9);

  shell(screen, 'STAGE 1: E40');
  for (let x = 4; x < 75; x += 3) {
    if ((x * 7) % 11 < 6) put(x, 4 + x % 4, '.', 'dim');
  }
  put(5, 7, '__/\\____/\\_______', 'pink');
  put(54, 7, '_____/\\___/\\____', 'pink');
  put(38, 7, '*', 'amber');
  for (let y = 8; y <= 19; y++) {
    const spread = y - 7;
    const edge = Math.round(2.8 * spread);
    put(38 - edge, y, '/', 'cyan');
    put(38 + edge, y, '\\', 'cyan');
    if ((spread + 24 - tick % 4) % 4 < 2) {
      const divider = Math.max(1, Math.round(edge / 3));
      put(38 - divider, y, '/', 'white');
      put(38 + divider, y, '\\', 'white');
    }
    const shoulder = Math.min(37, edge + 4);
    if ((y - tick) % 3 === 0) {
      put(38 - shoulder, y, '=', 'pink');
      put(38 + shoulder, y, '=', 'pink');
    }
  }
  if (onRamp) {
    ['+===================+', '| E40   GENT ↑      |', '| Affligem 19       |', '+===================+']
      .forEach((line, index) => put(5, 8 + index, line, index % 3 === 0 ? 'blue' : 'white'));
  }
  sedan.forEach((line, index) => put(carX, 13 + index, line, index === 3 ? 'red' : 'cyan'));
  put(carX + 9, 15, 'BYD', 'white');
  put(carX + 9, 16, 'GABE', 'amber');
  if (flash) put(carX - 2, 16, '◀', 'amber');
  if (complete) center(5, '<<  LANE CHANGE COMPLETE  >>', 'green');

  put(2, 21, '139 km/u', 'white');
  put(16, 21, `GENT ${km} km`, 'cyan');
  put(33, 21, complete ? 'LANE 2' : changing ? 'LANE 1 → LANE 2' : 'LANE 1', 'pink');
  put(57, 21, changing ? 'BLINKER: ON' : 'BLINKER: OFF', changing ? 'amber' : 'dim');
  return screen.finish();
}

const driver = [
  '      .-""""""-.',
  '     /  //////  \\',
  '    |  [##]-[##] |',
  '    |      >     |',
  '     \\   \\___/  /',
  '      \'-.____.-\'',
  '        /|  |\\',
  '   ____/ |__| \\____',
];
const thumbsUp = [
  '       __',
  '      /  \\',
  '      |  |',
  '      |  |____',
  '  ____/  /____\\',
  ' |    |  /_____)',
  ' |    |  /_____)',
  ' |____|\\_______)',
];

function finish(tick) {
  const screen = grid();
  const { put, center } = screen;
  shell(screen, 'LANE 2 // CLEAR');
  const inset = Math.max(0, 6 - tick);
  put(8 + inset, 4, '/' + '='.repeat(60 - 2 * inset) + '\\', 'cyan');
  for (let y = 5; y <= 15; y++) {
    put(8 + inset, y, '|', 'cyan');
    put(69 - inset, y, '|', 'cyan');
  }
  put(8 + inset, 16, '\\' + '='.repeat(60 - 2 * inset) + '/', 'cyan');
  driver.forEach((line, y) => put(19, y + 6, line, y === 2 ? 'pink' : 'white'));
  thumbsUp.forEach((line, y) => put(44, y + 7 + Math.max(0, 1 - tick), line, 'green'));
  center(18, 'MIDDENSTROOK SECURED ✓', 'green');
  center(21, 'corvus.gent', 'pink');
  return screen.finish();
}

export const frames = [
  ...Array.from({ length: 11 }, (_, tick) => boot(2 + tick * 2)),
  ...Array.from({ length: 43 }, (_, tick) => drive(tick)),
  ...Array.from({ length: 15 }, (_, tick) => finish(tick)),
];
