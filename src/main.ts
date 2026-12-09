import './style.css';
import { DIFFICULTIES, Game, type DifficultyId } from './game';

const LONG_PRESS_MS = 400;
const MOVE_TOLERANCE_PX = 10;

const NUMBER_COLORS = ['', '#0000ff', '#008000', '#ff0000', '#000080', '#800000', '#008080', '#000000', '#808080'];

const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg', '-': 'g',
};

const MINE_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><g stroke="#000" stroke-width="1.4"><line x1="8" y1="1.5" x2="8" y2="14.5"/><line x1="1.5" y1="8" x2="14.5" y2="8"/><line x1="3.6" y1="3.6" x2="12.4" y2="12.4"/><line x1="12.4" y1="3.6" x2="3.6" y2="12.4"/></g><circle cx="8" cy="8" r="4.7" fill="#000"/><rect x="5.6" y="5.6" width="2" height="2" fill="#fff"/></svg>`;
const FLAG_SVG = `<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M9.5 2 L9.5 8.5 L3 5.3 Z" fill="#f00"/><rect x="8.5" y="2" width="1.5" height="10"/><rect x="6" y="11" width="6" height="1.5"/><rect x="3.5" y="12.5" width="11" height="1.8"/></svg>`;
const WRONG_SVG = MINE_SVG.replace('</svg>', `<g stroke="#f00" stroke-width="1.6"><line x1="2" y1="2" x2="14" y2="14"/><line x1="14" y1="2" x2="2" y2="14"/></g></svg>`);

type Face = 'smile' | 'wow' | 'win' | 'dead';
const FACE_EYES = '<circle cx="9" cy="10" r="1.3"/><circle cx="15" cy="10" r="1.3"/>';
const FACE_PARTS: Record<Face, string> = {
  smile: `${FACE_EYES}<path d="M7.5 14 Q12 18.5 16.5 14" fill="none" stroke="#000" stroke-width="1.3"/>`,
  wow: `${FACE_EYES}<circle cx="12" cy="15.5" r="2.2" fill="none" stroke="#000" stroke-width="1.3"/>`,
  win: `<path d="M4 9.5 H20" stroke="#000" stroke-width="1"/><path d="M6 9 H11 L10.5 12 H7 Z M13 9 H18 L17 12 H13.5 Z"/><path d="M7.5 14.5 Q12 18.5 16.5 14.5" fill="none" stroke="#000" stroke-width="1.3"/>`,
  dead: `<g stroke="#000" stroke-width="1.2"><path d="M7.5 8.5 L10.5 11.5 M10.5 8.5 L7.5 11.5 M13.5 8.5 L16.5 11.5 M16.5 8.5 L13.5 11.5"/><path d="M7.5 17 Q12 12.8 16.5 17" fill="none"/></g>`,
};
const faceSvg = (face: Face) =>
  `<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="10" fill="#ff0" stroke="#000" stroke-width="1"/>${FACE_PARTS[face]}</svg>`;

// ---------- Estructura de la página ----------

const app = document.querySelector<HTMLDivElement>('#app')!;
app.innerHTML = `
  <div class="window">
    <div class="titlebar">Buscaminas</div>
    <nav class="menubar" aria-label="Dificultad">
      ${(Object.keys(DIFFICULTIES) as DifficultyId[])
        .map((id) => `<button type="button" data-difficulty="${id}">${DIFFICULTIES[id].label}</button>`)
        .join('')}
    </nav>
    <div class="panel">
      <div class="header sunken">
        <div class="counter" id="mines" role="img"></div>
        <button type="button" class="face" id="face" aria-label="Nueva partida"></button>
        <div class="counter" id="timer" role="img"></div>
      </div>
      <div class="board-scroll sunken"><div class="board" id="board"></div></div>
    </div>
  </div>`;

const boardEl = document.querySelector<HTMLDivElement>('#board')!;
const faceEl = document.querySelector<HTMLButtonElement>('#face')!;
const minesEl = document.querySelector<HTMLDivElement>('#mines')!;
const timerEl = document.querySelector<HTMLDivElement>('#timer')!;
const menuButtons = document.querySelectorAll<HTMLButtonElement>('[data-difficulty]');

for (const counter of [minesEl, timerEl]) {
  counter.innerHTML = Array.from({ length: 3 }, () =>
    `<span class="digit">${[...'abcdefg'].map((s) => `<i class="seg ${s}"></i>`).join('')}</span>`,
  ).join('');
}

// ---------- Estado ----------

let difficulty: DifficultyId = 'beginner';
let game: Game;
let cellEls: HTMLDivElement[] = [];
let timerId: number | undefined;
let pressedCells: number[] = [];

function newGame(id: DifficultyId = difficulty): void {
  difficulty = id;
  const { cols, rows, mines } = DIFFICULTIES[id];
  game = new Game(cols, rows, mines);
  stopTimer();
  cancelTouch();
  mouseDown = false;
  pressedCells = [];

  boardEl.style.gridTemplateColumns = `repeat(${cols}, var(--cell))`;
  boardEl.replaceChildren();
  cellEls = game.cells.map((_, i) => {
    const el = document.createElement('div');
    el.className = 'cell';
    el.dataset.i = String(i);
    boardEl.append(el);
    return el;
  });
  menuButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.difficulty === id)));
  render();
}

// ---------- Dibujo ----------

function renderCounter(el: HTMLElement, value: number, label: string): void {
  const v = Math.max(-99, Math.min(999, value));
  const text = v < 0 ? '-' + String(-v).padStart(2, '0') : String(v).padStart(3, '0');
  el.querySelectorAll('.digit').forEach((digit, k) => {
    const on = SEGMENTS[text[k]];
    digit.querySelectorAll('.seg').forEach((seg) => {
      seg.classList.toggle('on', on.includes(seg.classList[1]));
    });
  });
  el.setAttribute('aria-label', `${label}: ${v}`);
}

function cellView(i: number): { key: string; cls: string; html: string } {
  const cell = game.cells[i];
  const lost = game.status === 'lost';
  if (lost && cell.mine && cell.state !== 'flagged') {
    const exploded = i === game.explodedIndex;
    return { key: exploded ? 'boom' : 'mine', cls: exploded ? 'cell revealed exploded' : 'cell revealed', html: MINE_SVG };
  }
  if (lost && cell.state === 'flagged' && !cell.mine) {
    return { key: 'wrong', cls: 'cell revealed', html: WRONG_SVG };
  }
  if (cell.state === 'flagged') return { key: 'flag', cls: 'cell', html: FLAG_SVG };
  if (cell.state === 'hidden') {
    const pressed = pressedCells.includes(i);
    return { key: pressed ? 'pressed' : 'hidden', cls: pressed ? 'cell revealed' : 'cell', html: '' };
  }
  const n = cell.adjacent;
  return {
    key: `n${n}`,
    cls: 'cell revealed',
    html: n > 0 ? `<span style="color:${NUMBER_COLORS[n]}">${n}</span>` : '',
  };
}

function render(): void {
  for (let i = 0; i < cellEls.length; i++) {
    const el = cellEls[i];
    const view = cellView(i);
    if (el.dataset.key === view.key) continue;
    el.dataset.key = view.key;
    el.className = view.cls;
    el.innerHTML = view.html;
  }
  renderCounter(minesEl, game.minesLeft, 'Minas restantes');
  renderTimer();
  renderFace();

  if (game.status === 'playing' && timerId === undefined) {
    timerId = window.setInterval(renderTimer, 200);
  } else if (game.status !== 'playing') {
    stopTimer();
  }
}

function renderTimer(): void {
  renderCounter(timerEl, game.elapsedSeconds(), 'Tiempo');
}

function renderFace(): void {
  let face: Face = 'smile';
  if (game.status === 'won') face = 'win';
  else if (game.status === 'lost') face = 'dead';
  else if (pressedCells.length > 0) face = 'wow';
  if (faceEl.dataset.face !== face) {
    faceEl.dataset.face = face;
    faceEl.innerHTML = faceSvg(face);
  }
}

function stopTimer(): void {
  if (timerId !== undefined) window.clearInterval(timerId);
  timerId = undefined;
}

// ---------- Acciones ----------

function reveal(i: number): void {
  pressedCells = [];
  game.reveal(i);
  render();
}

function toggleFlag(i: number): boolean {
  const changed = game.toggleFlag(i);
  if (changed) render();
  return changed;
}

/** Hundimiento visual mientras se mantiene presionado (casilla o vecinas de un número). */
function setPressed(i: number | null): void {
  let next: number[] = [];
  if (i !== null && !game.isOver) {
    const cell = game.cells[i];
    if (cell.state === 'hidden') next = [i];
    else if (cell.state === 'revealed' && cell.adjacent > 0) {
      next = game.neighbors(i).filter((n) => game.cells[n].state === 'hidden');
    }
    if (cell.state !== 'flagged' && next.length === 0) next = [-1]; // solo cambia la carita
  }
  if (next.join() === pressedCells.join()) return;
  pressedCells = next;
  render();
}

function cellIndex(target: EventTarget | null): number {
  if (!(target instanceof Element)) return -1;
  const el = target.closest<HTMLElement>('.cell');
  return el && boardEl.contains(el) ? Number(el.dataset.i) : -1;
}

// ---------- Mouse ----------

let mouseDown = false;

boardEl.addEventListener('contextmenu', (e) => e.preventDefault());

boardEl.addEventListener('pointerdown', (e) => {
  const i = cellIndex(e.target);
  if (i < 0) return;
  if (e.pointerType === 'mouse') {
    if (e.button === 2) {
      toggleFlag(i);
    } else if (e.button === 0) {
      e.preventDefault();
      mouseDown = true;
      setPressed(i);
    }
    return;
  }
  startTouch(e, i);
});

boardEl.addEventListener('pointerover', (e) => {
  if (e.pointerType === 'mouse' && mouseDown) {
    const i = cellIndex(e.target);
    setPressed(i >= 0 ? i : null);
  }
});

boardEl.addEventListener('pointerleave', (e) => {
  if (e.pointerType === 'mouse' && mouseDown) setPressed(null);
});

window.addEventListener('pointerup', (e) => {
  if (e.pointerType === 'mouse') {
    if (!mouseDown || e.button !== 0) return;
    mouseDown = false;
    const i = cellIndex(e.target);
    pressedCells = [];
    if (i >= 0) reveal(i);
    else render();
    return;
  }
  endTouch(e);
});

// ---------- Táctil: toque descubre, pulsación larga marca ----------

interface TouchPress {
  id: number;
  index: number;
  x: number;
  y: number;
  timer: number;
  longPressed: boolean;
}
let touch: TouchPress | null = null;

function startTouch(e: PointerEvent, i: number): void {
  if (touch) {
    cancelTouch(); // segundo dedo (p. ej. zoom): no se descubre nada
    return;
  }
  touch = {
    id: e.pointerId,
    index: i,
    x: e.clientX,
    y: e.clientY,
    longPressed: false,
    timer: window.setTimeout(() => {
      if (!touch) return;
      touch.longPressed = true;
      pressedCells = [];
      if (toggleFlag(touch.index)) navigator.vibrate?.(25);
      else render();
    }, LONG_PRESS_MS),
  };
  setPressed(i);
}

function cancelTouch(): void {
  if (!touch) return;
  window.clearTimeout(touch.timer);
  touch = null;
  if (pressedCells.length > 0) setPressed(null);
}

function endTouch(e: PointerEvent): void {
  if (!touch || e.pointerId !== touch.id) return;
  const { index, longPressed, timer } = touch;
  window.clearTimeout(timer);
  touch = null;
  // Tras marcar con pulsación larga, levantar el dedo no descubre la casilla.
  if (longPressed) return;
  reveal(index);
}

window.addEventListener('pointermove', (e) => {
  if (!touch || e.pointerId !== touch.id) return;
  if (Math.hypot(e.clientX - touch.x, e.clientY - touch.y) > MOVE_TOLERANCE_PX) cancelTouch();
});
window.addEventListener('pointercancel', (e) => {
  if (touch && e.pointerId === touch.id) cancelTouch();
});
boardEl.parentElement!.addEventListener('scroll', cancelTouch, { passive: true });

// ---------- Carita, menú y teclado ----------

faceEl.addEventListener('click', () => newGame());
menuButtons.forEach((b) => b.addEventListener('click', () => newGame(b.dataset.difficulty as DifficultyId)));
window.addEventListener('keydown', (e) => {
  if (e.key === 'F2') {
    e.preventDefault();
    newGame();
  }
});

newGame('beginner');
