/* ============================================================
   BRITISH RETRO TIC-TAC-TOE — script.js
   Audio Engine · AI Logic · Victory Culture · The Rick Roll
   ============================================================ */

'use strict';

/* ── Audio Context ─────────────────────────────────────────── */
let audioCtx = null;

function getAudioCtx() {
  if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  return audioCtx;
}

/**
 * Play a single synthesized note.
 * Sawtooth oscillator → BiquadFilter (low-pass) → GainNode → destination
 * ADSR: fast attack (0.05s), smooth decay (0.4s)
 */
function playNote(frequency, delay = 0, duration = 0.45) {
  const ctx  = getAudioCtx();
  const t    = ctx.currentTime + delay;

  /* Oscillator */
  const osc  = ctx.createOscillator();
  osc.type   = 'sawtooth';
  osc.frequency.setValueAtTime(frequency, t);

  /* Optional second oscillator for G7 harmonics */
  let osc2 = null;
  if (frequency === NOTES[7]) {              // G7 cell
    osc2 = ctx.createOscillator();
    osc2.type = 'sawtooth';
    osc2.frequency.setValueAtTime(frequency * 1.5, t); // add 5th harmonic
  }

  /* Low-pass filter — warm 70s feel */
  const filter     = ctx.createBiquadFilter();
  filter.type      = 'lowpass';
  filter.frequency.setValueAtTime(1600, t);
  filter.Q.value   = 1.4;

  /* Gain (ADSR envelope) */
  const gain  = ctx.createGain();
  gain.gain.setValueAtTime(0, t);
  gain.gain.linearRampToValueAtTime(0.28, t + 0.05);          // Attack
  gain.gain.exponentialRampToValueAtTime(0.001, t + duration); // Decay → release

  /* Routing */
  osc.connect(filter);
  if (osc2) osc2.connect(filter);
  filter.connect(gain);
  gain.connect(ctx.destination);

  osc.start(t);
  osc.stop(t + duration + 0.02);
  if (osc2) { osc2.start(t); osc2.stop(t + duration + 0.02); }
}

/**
 * Cell frequencies (9 positions mapped to scale degrees)
 * C  Dm  Em  F  G  Am  Bb  G7  C8
 */
const NOTES = [
  261.63, // 0: C
  293.66, // 1: Dm
  329.63, // 2: Em
  349.23, // 3: F
  392.00, // 4: G
  440.00, // 5: Am
  466.16, // 6: Bb
  392.00, // 7: G7  (same root, harmonics added)
  523.25, // 8: C8
];

function playMoveSound(cellIndex) {
  playNote(NOTES[cellIndex]);
}

function playWinSequence(winCombo) {
  winCombo.forEach((idx, i) => playNote(NOTES[idx], i * 0.22, 0.55));
}

function playDrawSound() {
  // Descending minor stutter — feels defeated
  [330, 311, 277].forEach((f, i) => playNote(f, i * 0.15, 0.35));
}

/* ── Band Messages ─────────────────────────────────────────── */
const WIN_COMBOS = [
  [0,1,2], [3,4,5], [6,7,8],
  [0,3,6], [1,4,7], [2,5,8],
  [0,4,8], [2,4,6],
];

const BAND_MESSAGES = {
  '0,1,2': '♩ The Beatles — Let It Be Era',
  '3,4,5': '♪ Queen — Stadium Rock Anthem',
  '6,7,8': '♫ David Bowie — Starman Glam',
  '0,3,6': '♬ T. Rex — Electric Boogie',
  '1,4,7': '♩ Oasis — Britpop Glory',
  '2,5,8': '♪ Depeche Mode — 80s Synth-Wave',
  '0,4,8': '♫ Iggy Pop — Raw Energy Punk',
  '2,4,6': '♬ Pulp — Art-Pop Experiment',
};

/* ── Game State ────────────────────────────────────────────── */
const state = {
  board:    Array(9).fill(null),   // null | 'X' | 'O'
  current:  'X',                   // always starts with human
  gameOver: false,
  scores:   { X: 0, O: 0, D: 0 },
};

/* ── DOM References ────────────────────────────────────────── */
const cells       = document.querySelectorAll('.cell');
const statusText  = document.getElementById('statusText');
const bandMsg     = document.getElementById('bandMessage');
const btnReset    = document.getElementById('btnReset');
const scoreX      = document.getElementById('scoreX');
const scoreO      = document.getElementById('scoreO');
const scoreDraw   = document.getElementById('scoreDraw');
const winLine     = document.getElementById('winLine');

/* ── Helpers ───────────────────────────────────────────────── */
function setStatus(msg) { statusText.textContent = msg; }

function showBandMessage(msg) {
  bandMsg.textContent = msg;
  bandMsg.classList.add('visible');
}

function hideBandMessage() {
  bandMsg.classList.remove('visible');
  bandMsg.textContent = '';
}

function renderBoard() {
  cells.forEach((cell, i) => {
    cell.textContent = state.board[i] || '';
    cell.className   = 'cell';
    if (state.board[i]) cell.classList.add('taken', state.board[i].toLowerCase());
  });
}

function updateScores() {
  scoreX.textContent    = state.scores.X;
  scoreO.textContent    = state.scores.O;
  scoreDraw.textContent = state.scores.D;
}

/* ── Win detection ─────────────────────────────────────────── */
function checkWinner(board) {
  for (const combo of WIN_COMBOS) {
    const [a, b, c] = combo;
    if (board[a] && board[a] === board[b] && board[a] === board[c]) {
      return { player: board[a], combo };
    }
  }
  return null;
}

function isBoardFull(board) { return board.every(Boolean); }

/* ── Win line animation ─────────────────────────────────────── */
function showWinLine(combo) {
  const boardEl  = document.getElementById('board');
  const boardRect = boardEl.getBoundingClientRect();

  function cellCenter(idx) {
    const r = cells[idx].getBoundingClientRect();
    return {
      x: r.left + r.width  / 2 - boardRect.left,
      y: r.top  + r.height / 2 - boardRect.top,
    };
  }

  const start  = cellCenter(combo[0]);
  const end    = cellCenter(combo[2]);
  const dx     = end.x - start.x;
  const dy     = end.y - start.y;
  const length = Math.hypot(dx, dy);
  const angle  = Math.atan2(dy, dx) * (180 / Math.PI);

  winLine.style.cssText = `
    display: block;
    width: ${length}px;
    height: 5px;
    left: ${start.x}px;
    top: ${start.y - 2.5}px;
    transform: rotate(${angle}deg);
  `;
  requestAnimationFrame(() => winLine.classList.add('visible'));
}

function hideWinLine() {
  winLine.classList.remove('visible');
  winLine.style.display = 'none';
}

/* ── Winning cell highlight ────────────────────────────────── */
function flashWinners(combo) {
  combo.forEach(i => cells[i].classList.add('winner-flash'));
}

/* ── Game-over handler ─────────────────────────────────────── */
function handleWin(result) {
  state.gameOver = true;
  state.scores[result.player]++;
  updateScores();

  const comboKey = result.combo.join(',');
  const bandLine = BAND_MESSAGES[comboKey] || '';
  const who      = result.player === 'X' ? '✦ You win!' : '✦ AI wins!';

  setStatus(`${who}`);
  showBandMessage(bandLine);
  showWinLine(result.combo);
  flashWinners(result.combo);
  playWinSequence(result.combo);
}

function handleDraw() {
  state.gameOver = true;
  state.scores.D++;
  updateScores();
  playDrawSound();
  setStatus('DRAW: Never Gonna Give You Up! 🕺');
  showBandMessage('♬ Rick Astley — Forever Classic');
  setTimeout(() => {
    window.open('https://www.youtube.com/watch?v=dQw4w9WgXcQ', '_blank');
  }, 800);
}

/* ── AI Logic ──────────────────────────────────────────────── */
function getAIMove(board) {
  /* 1. Can AI win? */
  const winMove = findBestMove(board, 'O');
  if (winMove !== -1) return winMove;

  /* 2. Block human win? */
  const blockMove = findBestMove(board, 'X');
  if (blockMove !== -1) return blockMove;

  /* 3. Take center */
  if (!board[4]) return 4;

  /* 4. Take a corner */
  const corners = [0, 2, 6, 8].filter(i => !board[i]);
  if (corners.length) return corners[Math.floor(Math.random() * corners.length)];

  /* 5. Any remaining cell */
  const remaining = board.map((v, i) => v ? -1 : i).filter(i => i !== -1);
  return remaining[Math.floor(Math.random() * remaining.length)];
}

function findBestMove(board, player) {
  for (const [a, b, c] of WIN_COMBOS) {
    const line = [board[a], board[b], board[c]];
    const count = line.filter(v => v === player).length;
    const empties = [a, b, c].filter(i => !board[i]);
    if (count === 2 && empties.length === 1) return empties[0];
  }
  return -1;
}

/* ── Place a piece ─────────────────────────────────────────── */
function placePiece(index, player) {
  state.board[index] = player;
  const cell = cells[index];
  cell.textContent = player;
  cell.classList.add('taken', player.toLowerCase(), 'pop');
  cell.addEventListener('animationend', () => cell.classList.remove('pop'), { once: true });

  playMoveSound(index);

  const result = checkWinner(state.board);
  if (result) { handleWin(result); return true; }
  if (isBoardFull(state.board)) { handleDraw(); return true; }
  return false;
}

/* ── Human turn ────────────────────────────────────────────── */
function handleCellClick(e) {
  const cell  = e.currentTarget;
  const index = parseInt(cell.dataset.index, 10);

  if (state.gameOver || state.board[index] || state.current !== 'X') return;

  // Resume AudioContext (required by browsers after user gesture)
  if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();

  const done = placePiece(index, 'X');
  if (done) return;

  state.current = 'O';
  setStatus('AI is thinking…');

  setTimeout(aiTurn, 420); // small delay for UX
}

/* ── AI turn ───────────────────────────────────────────────── */
function aiTurn() {
  if (state.gameOver) return;

  const move = getAIMove(state.board);
  if (move === undefined || move === null) return;

  const done = placePiece(move, 'O');
  if (done) return;

  state.current = 'X';
  setStatus('Your move, maestro.');
}

/* ── Reset ─────────────────────────────────────────────────── */
function resetGame() {
  state.board    = Array(9).fill(null);
  state.current  = 'X';
  state.gameOver = false;

  cells.forEach(c => {
    c.textContent = '';
    c.className   = 'cell';
  });

  hideWinLine();
  hideBandMessage();
  setStatus('Your move, maestro.');
}

/* ── Event listeners ───────────────────────────────────────── */
cells.forEach(cell => cell.addEventListener('click', handleCellClick));
btnReset.addEventListener('click', resetGame);
