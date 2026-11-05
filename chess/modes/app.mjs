import { MODES, MODE_BY_ID } from "./catalog.mjs";
import { RULES } from "./rules.mjs";
import { COLORS, NAMES, SYMBOLS, owner, copy, positionKey } from "./core.mjs";
import { winnerLabel } from "./outcome.mjs";
import { renderBoard, renderHistory } from "./board.mjs";
import { BlitzClock, clockText } from "./clock.mjs";

const element = id => document.getElementById(id);
const classic = window.ClassicChess;
const clock = new BlitzClock();
let mode = "classic", rules = null, game = null, initial = null, records = [], outcome = null;
let selected = null, moves = [], available = [], worker = null, botTimer = null, request = 0;
let human = "w", opponents = "bots", flipped = false, replay = null;
const variantsKey = "chess-modes-v1";

function saveMode() {
  try { localStorage.setItem(variantsKey, JSON.stringify({ mode, human, opponents })); } catch { /* Local storage is optional. */ }
}

function cancelBot() {
  request += 1;
  if (botTimer !== null) clearTimeout(botTimer);
  botTimer = null;
  worker?.terminate(); worker = null;
}

function renderClocks() {
  const remaining = clock.read();
  element("clock-white").textContent = clockText(remaining.w);
  element("clock-black").textContent = clockText(remaining.b);
  for (const color of ["w", "b"]) {
    const view = document.querySelector(`[data-clock="${color}"]`);
    view.classList.toggle("active", clock.active === color);
    view.classList.toggle("low", remaining[color] < 30000);
  }
}

function syncClassic(detail) {
  if (mode !== "blitz") return;
  if (detail.action === "reset") clock.reset();
  if (detail.action === "move") {
    const flag = clock.move(detail.mover, detail.turn);
    if (flag) classic.timeout(flag);
  }
  if (detail.action === "undo") clock.undo(detail.moves, detail.turn);
  if (detail.action === "end") clock.stop();
  renderClocks();
}
window.addEventListener("chess:classic", event => syncClassic(event.detail));
setInterval(() => {
  if (mode !== "blitz") return;
  const flag = clock.flag();
  if (flag) { clock.stop(); classic.timeout(flag); }
  renderClocks();
}, 100);

function promotionChoices(candidates) {
  const panel = element("promotion-choice");
  panel.replaceChildren(); panel.hidden = false;
  const label = document.createElement("span"); label.textContent = "Выберите фигуру для превращения пешки"; panel.append(label);
  for (const move of candidates) {
    const button = document.createElement("button"); button.type = "button";
    button.textContent = SYMBOLS[move.promotion]; button.setAttribute("aria-label", `Превратить в ${NAMES[move.promotion]}`);
    button.addEventListener("click", () => { panel.hidden = true; makeMove(move); }); panel.append(button);
  }
  panel.querySelector("button")?.focus();
}

function canPlay() { return !outcome && replay === null && (opponents === "friends" || game.turn === human); }
function undoIndex() {
  if (opponents === "friends") return records.length - 1;
  for (let i = records.length - 1; i >= 0; i -= 1) if (owner(records[i].piece) === human) return i;
  return -1;
}

function paint() {
  const shown = replay === null ? game : replay === 0 ? initial : records[replay - 1].after;
  renderBoard(element("variant-board"), shown, rules, selected, moves, flipped);
  const total = records.length;
  renderHistory(element("move-list"), records, rules.geometry, replay ?? total);
  element("move-count").textContent = `${total} ${total === 1 ? "ход" : total >= 2 && total <= 4 ? "хода" : "ходов"}`;
  element("undo-turn").disabled = undoIndex() === -1;
  element("undo-turn").title = opponents === "friends" ? "Отменить последний ход" : "Отменить свой ход и ответы ботов";
  element("replay-controls").hidden = !outcome || !total;
  const index = replay ?? total;
  element("replay-first").disabled = element("replay-previous").disabled = index === 0;
  element("replay-next").disabled = element("replay-last").disabled = index === total;
  element("replay-position").textContent = index === total ? "Финальная позиция" : `Ход ${index} из ${total}`;
  element("move-list").querySelectorAll("button").forEach(button => { button.disabled = !outcome; });
  if (replay !== null && replay !== total) element("status").textContent = `Просмотр партии · ${index} из ${total}`;
  else if (outcome) element("status").textContent = winnerLabel(outcome, COLORS);
  else element("status").textContent = `${COLORS[game.turn]}${rules.check(game, game.turn) ? " · Шах!" : ""} · ${opponents === "friends" ? "ход игрока" : game.turn === human ? "ваш ход" : "ход бота"}`;
  element("variant-player-note").textContent = opponents === "friends" ? mode === "three" ? "Три игрока · белые → красные → чёрные" : "Два игрока · по очереди" : `Вы: ${COLORS[human].toLowerCase()}${mode === "three" ? " · два независимых бота" : ""}`;
}

function makeMove(move) {
  if (outcome) return;
  const piece = game.board[move.from];
  let next = rules.apply(game, move);
  if (rules.settle) next = rules.settle(next);
  records.push({ piece, move: { ...move }, after: copy(next) });
  game = next; selected = null; moves = []; replay = null;
  outcome = rules.outcome(game);
  if (!outcome) {
    const key = positionKey(game);
    if ([initial, ...records.map(record => record.after)].filter(position => positionKey(position) === key).length >= 3) outcome = { winner: null, reason: "Троекратное повторение" };
  }
  available = outcome ? [] : rules.legal(game);
  element("promotion-choice").hidden = true;
  paint();
  element("move-list").scrollTop = element("move-list").scrollHeight;
  scheduleBot();
}

function fallbackBot(token) {
  if (token !== request || outcome || game.turn === human) return;
  element("thinking").textContent = "";
  if (available.length) makeMove(available[0]);
}

function scheduleBot() {
  if (outcome || opponents === "friends" || game.turn === human) { element("thinking").textContent = ""; return; }
  const token = ++request;
  element("thinking").textContent = `${COLORS[game.turn]} · бот анализирует позицию…`;
  botTimer = setTimeout(() => {
    botTimer = null;
    if (token !== request) return;
    try {
      worker = new Worker(new URL("./bot-worker.mjs", import.meta.url), { type: "module" });
      worker.onmessage = event => {
        if (token !== request || event.data.request !== token) return;
        worker?.terminate(); worker = null;
        const proposed = event.data.move;
        const move = available.find(candidate => proposed && candidate.from === proposed.from && candidate.to === proposed.to && candidate.promotion === proposed.promotion);
        if (move) makeMove(move); else fallbackBot(token);
      };
      worker.onerror = () => { worker?.terminate(); worker = null; fallbackBot(token); };
      worker.postMessage({ state: game, difficulty: Number(element("difficulty").value), request: token });
    } catch { fallbackBot(token); }
  }, 250);
}

function restartVariant() {
  cancelBot();
  game = rules.initial(); initial = copy(game); records = []; outcome = null; selected = null; moves = []; replay = null;
  available = rules.legal(game); element("promotion-choice").hidden = true;
  paint(); scheduleBot();
}

function selectMode(next) {
  if (!MODE_BY_ID[next]) next = "classic";
  cancelBot(); classic.deactivate(); clock.stop();
  mode = next; rules = RULES[mode] || null;
  if (mode !== "three" && human === "r") human = "w";
  flipped = human === "b";
  const description = MODE_BY_ID[mode];
  document.body.dataset.mode = mode;
  element("mode-title").textContent = description.name; element("mode-badge").textContent = description.badge;
  element("mode-description").textContent = description.description;
  element("mode-buttons").querySelectorAll("button").forEach(button => button.setAttribute("aria-pressed", String(button.dataset.mode === mode)));
  element("board").hidden = Boolean(rules); element("variant-board").hidden = !rules;
  element("variant-options").hidden = !rules; element("mode-engine-note").hidden = !rules;
  element("variant-restart").hidden = !rules;
  element("blitz-clocks").hidden = mode !== "blitz";
  element("promotion-choice").hidden = true;
  element("thinking").textContent = "";
  element("difficulty").disabled = Boolean(rules) && opponents === "friends";
  element("restart").style.display = "none";
  element("switch").textContent = rules && opponents === "friends" ? "Повернуть доску" : "Сменить сторону";
  if (rules) restartVariant(); else { clock.reset(); classic.activate(); renderClocks(); }
  saveMode();
}

function selectCell(id) {
  if (!canPlay()) return;
  const candidates = moves.filter(move => move.to === id);
  if (candidates.length) {
    if (candidates.some(move => move.promotion)) promotionChoices(candidates); else makeMove(candidates[0]);
    return;
  }
  element("promotion-choice").hidden = true;
  selected = owner(game.board[id]) === game.turn ? id : null;
  moves = selected ? available.filter(move => move.from === selected) : [];
  paint();
}

element("variant-board").addEventListener("click", event => { const cell = event.target.closest("[data-cell]"); if (cell) selectCell(cell.dataset.cell); });
element("variant-board").addEventListener("keydown", event => {
  const cell = event.target.closest("[data-cell]"); if (!cell) return;
  if ((event.key === "Enter" || event.key === " ") && cell.tagName.toLowerCase() === "g") { event.preventDefault(); selectCell(cell.dataset.cell); }
  if (event.key === "Escape") { selected = null; moves = []; element("promotion-choice").hidden = true; paint(); }
  const direction = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: 8, ArrowUp: -8 }[event.key];
  if (direction) {
    event.preventDefault();
    const cells = [...element("variant-board").querySelectorAll("[data-cell]")], index = cells.indexOf(cell);
    cells[Math.max(0, Math.min(cells.length - 1, index + direction))]?.focus();
  }
});
element("promotion-choice").addEventListener("keydown", event => {
  if (event.key !== "Escape") return;
  element("promotion-choice").hidden = true;
  if (selected) element("variant-board").querySelector(`[data-cell="${selected}"]`)?.focus();
});

element("variant-opponents").addEventListener("change", event => { opponents = event.target.value; selectMode(mode); });
element("variant-restart").addEventListener("click", restartVariant);
element("difficulty").addEventListener("change", () => {
  if (!rules) return;
  const select = element("difficulty");
  element("level-indicator").textContent = `Уровень ${Number(select.value) + 1} из 13 · ${select.selectedOptions[0].textContent.split(" · ")[1]}`;
  restartVariant();
});

function intercept(id, action) {
  element(id).addEventListener("click", event => {
    if (!rules) return;
    event.preventDefault(); event.stopImmediatePropagation(); action(event);
  }, true);
}
intercept("switch", () => {
  if (opponents === "friends") { flipped = !flipped; paint(); return; }
  human = mode === "three" ? ["w", "r", "b"][( ["w", "r", "b"].indexOf(human) + 1) % 3] : human === "w" ? "b" : "w";
  flipped = human === "b"; saveMode(); restartVariant();
});
intercept("restart", restartVariant);
intercept("undo-turn", () => {
  const index = undoIndex(); if (index < 0) return;
  cancelBot(); game = copy(index ? records[index - 1].after : initial); records = records.slice(0, index);
  selected = null; moves = []; outcome = null; replay = null; available = rules.legal(game);
  element("promotion-choice").hidden = true; paint(); scheduleBot();
});
for (const [id, change] of [["replay-first", () => 0], ["replay-previous", () => (replay ?? records.length) - 1], ["replay-next", () => (replay ?? records.length) + 1], ["replay-last", () => records.length]]) intercept(id, () => {
  if (!outcome) return; replay = Math.max(0, Math.min(records.length, change())); paint();
});
intercept("move-list", event => {
  const entry = event.target.closest("[data-variant-history]");
  if (entry && outcome) { replay = Number(entry.dataset.variantHistory); paint(); }
});

for (const entry of MODES) {
  const button = document.createElement("button"); button.type = "button"; button.className = "mode-button";
  button.textContent = entry.name; button.dataset.mode = entry.id; button.setAttribute("aria-pressed", "false");
  button.addEventListener("click", () => selectMode(entry.id)); element("mode-buttons").append(button);
}
let remembered = {};
try { remembered = JSON.parse(localStorage.getItem(variantsKey) || "{}"); } catch { /* Start with classic if storage is unavailable. */ }
if (["w", "r", "b"].includes(remembered.human)) human = remembered.human;
if (["bots", "friends"].includes(remembered.opponents)) opponents = remembered.opponents;
element("variant-opponents").value = opponents;
element("status").setAttribute("aria-live", "polite");
selectMode(remembered.mode || "classic");
