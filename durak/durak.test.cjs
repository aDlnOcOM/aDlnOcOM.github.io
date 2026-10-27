const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function harness({ motion = false, animations = true } = {}) {
  let now = 0, sequence = 0, random = .5, document;
  const timers = new Map(), nodes = new Map(), events = {}, windowEvents = {}, animated = [];
  const timeout = (fn, delay = 0) => { const id = ++sequence; timers.set(id, { fn, at: now + delay }); return id; };
  const clear = id => timers.delete(id);
  const emit = (map, type, event = {}) => (map[type] || []).forEach(fn => fn({ preventDefault() {}, ...event }));
  class Element {
    constructor(tag = 'div', id = '') {
      this.tagName = tag.toUpperCase(); this.id = id; this.children = []; this.dataset = {}; this.style = {}; this.attrs = {}; this.listeners = {};
      this.hidden = false; this.disabled = false; this.isConnected = true; this.value = ''; this.className = ''; this.textContent = ''; this.scrollLeft = 0; this.markupWrites = 0;
      this.classList = {
        add: (...names) => { this.className += ' ' + names.join(' '); },
        toggle: (name, on) => { const classes = new Set(this.className.split(/\s+/)); on ? classes.add(name) : classes.delete(name); this.className = [...classes].join(' '); }
      };
      if (!animations) this.animate = undefined;
    }
    set innerHTML(value) { this.markupWrites++; this.html = value; this.children.forEach(c => { c.isConnected = false; }); this.children = []; }
    get innerHTML() { return this.html || ''; }
    setAttribute(name, value) { this.attrs[name] = value; }
    appendChild(child) { return this.insertBefore(child, null); }
    insertBefore(child, reference) {
      if (child === reference) return child;
      child.remove();
      const index = reference ? this.children.indexOf(reference) : this.children.length;
      assert.ok(index >= 0, 'reference belongs to parent');
      child.parent = this; child.isConnected = true; this.children.splice(index, 0, child); return child;
    }
    remove() { if (this.parent) this.parent.children = this.parent.children.filter(c => c !== this); this.isConnected = false; }
    focus() { document.activeElement = this; }
    addEventListener(type, fn) { (this.listeners[type] ||= []).push(fn); }
    querySelectorAll(selector) {
      const all = this.children.flatMap(c => [c, ...c.querySelectorAll('*')]);
      if (selector === '*') return all;
      if (selector === '.card') return all.filter(c => c.className.split(/\s+/).includes('card'));
      if (selector === '[data-card-id]') return all.filter(c => c.dataset.cardId);
      const index = selector.match(/data-player-index="(\d+)"/);
      return index ? all.filter(c => c.dataset.playerIndex === Number(index[1]) || c.dataset.playerIndex === index[1]) : [];
    }
    querySelector(selector) { return this.querySelectorAll(selector)[0] || null; }
    getBoundingClientRect() {
      const onTable = this.parent?.className === 'battle-pair';
      const slot = onTable ? this.parent.parent.children.indexOf(this.parent) : 0;
      const defense = onTable && this.parent.children.indexOf(this) === 1;
      const left = onTable ? 160 + slot * 94 + (defense ? 11 : 0) : this.id === 'discard-stack' ? 710 : this.parent?.id === 'human-hand' ? 30 + this.parent.children.indexOf(this) * 42 - this.parent.scrollLeft : 30;
      const top = onTable ? 270 + (defense ? 9 : 0) : this.id === 'human-hand' || this.parent?.id === 'human-hand' ? 600 : 80;
      return { left, top, width: 62, height: 90, right: left + 62, bottom: top + 90 };
    }
    animate(frames, options) {
      const listeners = {}, animation = { frames, options, addEventListener: (key, fn) => { listeners[key] = fn; }, cancel: () => { clear(animation.timer); listeners.cancel?.(); }, pause: () => clear(animation.timer), play: () => { clear(animation.timer); animation.timer = timeout(() => listeners.finish?.(), options.duration + (options.delay || 0)); } };
      animation.play(); animated.push(animation); return animation;
    }
  }
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  for (const m of html.matchAll(/<([\w-]+)\b[^>]*\bid="([^"]+)"[^>]*>/g)) { const element = new Element(m[1], m[2]); element.hidden = /\bhidden\b/.test(m[0]); nodes.set(m[2], element); }
  Object.entries({ 'deck-size': '36', variant: 'throw-in', 'thrower-scope': 'all', 'fair-play': 'fair', 'finish-rule': 'classic', 'player-count': '3', 'bot-level': '5', 'bot-pace': 'normal' }).forEach(([key, value]) => { nodes.get(key).value = value; });
  document = { body: new Element('body'), hidden: false, activeElement: null, createElement: tag => new Element(tag), getElementById: id => { assert.ok(nodes.has(id), id); return nodes.get(id); }, addEventListener: (key, fn) => { (events[key] ||= []).push(fn); } };
  const window = { innerWidth: 1000, innerHeight: 800, matchMedia: () => ({ matches: motion }), confirm: () => true, addEventListener: (key, fn) => { (windowEvents[key] ||= []).push(fn); } };
  const math = Object.create(Math); math.random = () => typeof random === 'function' ? random() : random;
  const context = vm.createContext({ document, window, setTimeout: timeout, clearTimeout: clear, Math: math, localStorage: { getItem: () => null, setItem() {} } });
  const exported = ['state', 'startGame', 'backToSetup', 'continueGame', 'botMove', 'playAttack', 'playDefense', 'transfer', 'takeTable', 'pass', 'finishRound', 'render', 'humanCanUse', 'canAttack', 'canDefend', 'canTransfer', 'firstUncovered', 'bestCard', 'throwProbability', 'transferProbability', 'attackScore', 'profile', 'setPaused', 'allTableCards', 'createDeck'];
  const source = fs.readFileSync(path.join(__dirname, 'script.js'), 'utf8').replace(/\}\)\(\);\s*$/, `globalThis.api = { ${exported.join(',')} }; })();`);
  vm.runInContext(source, context);
  return { ...context.api, nodes, document, animated, timers,
    rng(value) { random = value; },
    click(id) { const node = nodes.get(id); if (!node.disabled) emit(node.listeners, 'click'); },
    event(type, event) { emit(events, type, event); },
    windowEvent(type) { emit(windowEvents, type); },
    tick(ms) { const end = now + ms; let guard = 0; while (true) { const next = [...timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at)[0]; if (!next) break; assert.ok(++guard < 10000, 'no timer loop'); const [id, timer] = next; timers.delete(id); now = timer.at; timer.fn(); } now = end; }
  };
}

const card = (rank, suit = '♠') => ({ rank, suit, id: `${rank}-${suit}` });
function position(h, { hands, active = 1, attacker = 1, defender = 0, phase = 'attack', table = [], deck = [] }) {
  h.backToSetup();
  Object.assign(h.state, { config: { deckSize: 36, playerCount: hands.length, variant: 'throw-in', throwerScope: 'all', fairPlay: 'fair', finishRule: 'classic', botLevel: 5 },
    players: hands.map((hand, index) => ({ id: index, name: index ? `Бот ${index}` : 'Вы', hand, out: false, place: null })), trumpSuit: '♥', trumpCard: card('6', '♥'), deck, discard: [], table, active, attacker, defender, phase, handLimit: 6, round: 1, roundExits: [], nextPlace: 1, result: null });
  h.nodes.get('game-screen').hidden = false; h.render();
}

test('new games deal the complete deck and expose pace independently of difficulty', () => {
  const h = harness(); h.startGame(); assert.equal(h.state.players.length, 3); assert.equal(h.state.players.flatMap(p => p.hand).length + h.state.deck.length, 36);
  assert.match(h.nodes.get('ai-description').textContent, /Скрытые карты/); assert.equal(h.nodes.get('bot-pace').value, 'normal');
});

test('bot deliberation precedes animation and human controls unlock only after landing', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')], [card('9')]] }); h.continueGame();
  h.tick(1800); assert.equal(h.state.table.length, 0); h.tick(25); assert.equal(h.state.table.length, 1); assert.equal(h.state.busy, true); assert.equal(h.nodes.get('take-button').disabled, true);
  h.tick(619); assert.equal(h.state.busy, true); h.tick(1); assert.equal(h.state.busy, false); assert.equal(h.nodes.get('take-button').disabled, false); assert.match(h.nodes.get('status').textContent, /Ваш ход/);
});

test('flight lands on the actual defense rectangle with responsive dimensions and one visible card', () => {
  const h = harness(); position(h, { hands: [[card('7'), card('9')], [card('8')]], active: 0, defender: 0, phase: 'defend', table: [{ attack: card('6'), defense: null }] });
  h.playDefense(0, h.state.players[0].hand[0]); const destination = h.nodes.get('table').querySelectorAll('.card')[1];
  const flight = h.document.body.children[0], target = destination.getBoundingClientRect(); assert.equal(flight.style.width, '62px'); assert.equal(destination.style.visibility, 'hidden');
  const x = parseFloat(flight.style.left) + 31, y = parseFloat(flight.style.top) + 45;
  const flightAnimation = h.animated.find(animation => animation.options.duration === 480);
  assert.match(flightAnimation.frames.at(-1).transform, new RegExp(`translate\\(${target.left + 31 - x}px, ${target.top + 45 - y}px\\)`));
  h.tick(480); assert.equal(destination.style.visibility, ''); assert.equal(h.document.body.children.length, 0);
});

test('several transferred cards are defended one at a time without stalling', () => {
  const h = harness(); position(h, { hands: [[card('9')], [card('7'), card('8')], [card('10')]], active: 1, defender: 1, attacker: 0, phase: 'defend', table: [{ attack: card('6'), defense: null }, { attack: card('6', '♣'), defense: null }] });
  h.state.players[1].hand[1] = card('7', '♣'); h.continueGame(); h.tick(1575); assert.ok(h.state.table[0].defense); assert.equal(h.state.table[1].defense, null);
  h.tick(620); assert.ok(h.state.pending); h.tick(1575); assert.ok(h.state.table[1].defense);
});

test('unchanged renders retain cards, focus, scroll and cached stock markup', () => {
  const h = harness(); position(h, { hands: [[card('7'), card('9')], [card('8')]], active: 0, phase: 'defend', table: [{ attack: card('6'), defense: null }] });
  const hand = h.nodes.get('human-hand'), first = hand.children[0], pair = h.nodes.get('table').children[0], attack = pair.children[0], opponent = h.nodes.get('opponents').children[0];
  const deck = h.nodes.get('deck-stack'), writes = deck.markupWrites;
  first.focus(); hand.scrollLeft = 23; h.render(); h.render();
  assert.equal(hand.children[0], first); assert.equal(h.document.activeElement, first); assert.equal(hand.scrollLeft, 23);
  assert.equal(h.nodes.get('table').children[0], pair); assert.equal(pair.children[0], attack);
  assert.equal(h.nodes.get('opponents').children[0], opponent); assert.equal(deck.markupWrites, writes);
  assert.equal(h.animated.length, 0);
  h.playDefense(0, h.state.players[0].hand[0]);
  const defense = pair.children[1]; h.render();
  assert.equal(pair.children[0], attack); assert.equal(pair.children[1], defense); assert.equal(defense.style.visibility, 'hidden');
});

test('hand changes move retained cards without restarting motion on status renders', () => {
  const h = harness(); position(h, { hands: [[card('6'), card('7'), card('8')], [card('9')]], active: 0, attacker: 0, defender: 1 });
  const hand = h.nodes.get('human-hand'), retained = hand.children[1];
  h.playAttack(0, h.state.players[0].hand[0]);
  assert.equal(hand.children[0], retained); assert.equal(h.state.motions.size, 2);
  const shift = h.animated.find(animation => animation.options.duration === 280);
  assert.equal(shift.frames[0].translate, '42px 0px'); assert.equal(shift.frames[0].transform, undefined);
  const count = h.animated.length; h.render(); assert.equal(h.animated.length, count);
  h.setPaused(true); h.tick(10000); assert.equal(h.state.motions.size, 2);
  h.setPaused(false); h.tick(280); assert.equal(h.state.motions.size, 0);
  h.state.players[0].hand.push(card('10')); h.render();
  assert.equal(h.animated.at(-1).frames[0].opacity, 0);
  h.backToSetup(); assert.equal(h.state.motions.size, 0); assert.equal(h.state.flights.size, 0);
});

test('cleanup sources stay hidden after landing until the round removes them', () => {
  const h = harness(); position(h, { hands: [[card('10')], [card('9')], [card('8')]], table: [{ attack: card('6'), defense: card('7') }] });
  const cards = h.nodes.get('table').querySelectorAll('.card');
  h.finishRound(true); h.tick(900 + 515);
  assert.equal(h.state.round, 1); assert.equal(h.state.flights.size, 0);
  assert.ok(cards.every(node => node.style.visibility === 'hidden'));
  h.render(); assert.ok(cards.every(node => node.style.visibility === 'hidden'));
  h.tick(105); assert.equal(h.state.round, 2); assert.equal(h.nodes.get('table').children.length, 0);
});

test('reduced motion suppresses hand shifts and resize clears active layout effects', () => {
  for (const motion of [true, false]) {
    const h = harness({ motion }); position(h, { hands: [[card('6'), card('7')], [card('9')]], active: 0, attacker: 0, defender: 1 });
    h.playAttack(0, h.state.players[0].hand[0]); assert.equal(h.state.motions.size, motion ? 0 : 1);
    h.windowEvent('resize'); assert.equal(h.state.motions.size, 0); assert.equal(h.state.flights.size, 0);
  }
});

test('fully beaten table remains readable and cleanup completes before next round', () => {
  const h = harness(); position(h, { hands: [[card('10')], [card('9')], [card('8')]], table: [{ attack: card('6'), defense: card('7') }] });
  h.finishRound(true); assert.equal(h.state.phase, 'resolve'); h.tick(899); assert.equal(h.state.table.length, 1); assert.equal(h.state.discard.length, 0);
  h.tick(1); assert.equal(h.state.flights.size, 2); h.tick(619); assert.equal(h.state.round, 1); h.tick(1);
  assert.equal(h.state.round, 2); assert.equal(h.state.attacker, 0); assert.equal(h.state.discard.length, 2); assert.equal(h.state.table.length, 0);
});

test('taking collects every table card after the animation and skips the taker', () => {
  const h = harness(); position(h, { hands: [[card('10')], [card('9')], [card('8')]], defender: 0, active: 0, phase: 'defend', table: [{ attack: card('6'), defense: card('7') }, { attack: card('6', '♣'), defense: null }] });
  h.takeTable(0); assert.equal(h.state.players[0].hand.length, 1); assert.match(h.state.log[0], /3 карт/); h.tick(1555);
  assert.equal(h.state.players[0].hand.length, 4); assert.equal(h.state.discard.length, 0); assert.equal(h.state.attacker, 1);
});

test('pause and hidden tab freeze decisions; resume grants a full new thinking interval', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')]] }); h.continueGame(); h.tick(1000); h.setPaused(true); h.tick(100000); assert.equal(h.state.table.length, 0);
  h.setPaused(false); h.tick(1800); assert.equal(h.state.table.length, 0); h.document.hidden = true; h.event('visibilitychange'); h.tick(100000); assert.equal(h.state.table.length, 0);
  h.document.hidden = false; h.event('visibilitychange'); h.tick(1825); assert.equal(h.state.table.length, 1);
});

test('pause during a flight and restart cancel stale actions and visual clones', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')]] }); h.playAttack(1, h.state.players[1].hand[0]); h.tick(100); h.setPaused(true); h.tick(10000);
  assert.equal(h.state.busy, true); assert.equal(h.state.flights.size, 1); h.backToSetup(); assert.equal(h.state.flights.size, 0); h.tick(100000); assert.equal(h.state.phase, 'setup');
  h.startGame(); assert.equal(h.state.round, 1); assert.equal(h.nodes.get('game-screen').inert, false);
});

test('reduced motion and missing animation support retain the decision delay without ghosts', () => {
  for (const config of [{ motion: true }, { animations: false }]) {
    const h = harness(config); position(h, { hands: [[card('7')], [card('6'), card('8')]] }); h.continueGame(); h.tick(1824); assert.equal(h.state.table.length, 0); h.tick(1);
    assert.equal(h.document.body.children.length, 0); h.tick(620); assert.equal(h.state.busy, false);
  }
});

test('keyboard users receive focus on a legal response without forcing mouse focus', () => {
  for (const keyboard of [true, false]) {
    const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')]] });
    if (keyboard) h.event('keydown', { key: 'Tab' });
    h.continueGame(); h.tick(2445);
    assert.equal(h.state.active, 0);
    assert.equal(h.document.activeElement?.dataset?.cardId === '7-♠', keyboard);
  }
});

test('hostility rises monotonically against the human and high levels spare other bots', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')], [card('9')]] });
  let prior = -1;
  for (let level = 1; level <= 10; level++) { h.state.config.botLevel = level; const chance = h.throwProbability(1); assert.ok(chance > prior); prior = chance; }
  assert.equal(h.throwProbability(1), .98); h.state.defender = 2; assert.ok(h.throwProbability(1) < .13);
  h.state.players[1].hand = [card('6')]; assert.equal(h.throwProbability(1), 1, 'never sacrifice a legal finishing card to a coalition');
});

test('expert bots throw at human but pass on the same legal opportunity against another bot', () => {
  for (const defender of [0, 2]) { const h = harness(); position(h, { hands: [[card('8'), card('10')], [card('6', '♣'), card('9')], [card('J'), card('Q')]], defender, phase: 'throw', table: [{ attack: card('6'), defense: card('7') }] });
    h.state.config.botLevel = 10; h.state.throwQueue = [1]; h.state.throwCursor = 0; h.botMove();
    assert.equal(h.state.table.length, defender === 0 ? 2 : 1); assert.equal(h.state.phase, defender === 0 ? 'defend' : 'resolve');
  }
});

test('transfer preference targets humans but respects legal defense and transfer rules', () => {
  const h = harness(); position(h, { hands: [[card('9'), card('10')], [card('J'), card('Q')], [card('6', '♣'), card('7')]], active: 2, defender: 2, phase: 'defend', table: [{ attack: card('6'), defense: null }] });
  h.state.config.variant = 'transfer'; h.state.config.botLevel = 10; assert.equal(h.transferProbability(2), 1); assert.ok(h.transferProbability(1) < .14);
  h.botMove(); assert.equal(h.state.defender, 0); assert.equal(h.state.table.length, 2);
  h.state.table[0].defense = card('8'); assert.equal(h.canTransfer(card('6', '♦'), 0), false);
});

test('AI decisions do not inspect hidden card faces and random scores are sampled once per option', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('6'), card('8')]], deck: [card('A')] }); h.state.config.botLevel = 10; h.state.config.fairPlay = 'tricks';
  h.state.players[0].hand = [new Proxy({}, { get() { throw Error('read human card'); } })];
  h.state.deck = [new Proxy({}, { get() { throw Error('read hidden deck'); } })];
  assert.doesNotThrow(() => h.attackScore(h.state.players[1].hand[0], h.profile(), h.state.players[1]));
  let calls = 0; h.bestCard(h.state.players[1].hand, () => ++calls); assert.equal(calls, 2);
});

test('exiting is finalized after unresolved attacks, preventing an empty defender from vanishing', () => {
  const h = harness(); position(h, { hands: [[card('7')], [card('9')], [card('10')]], active: 0, defender: 0, phase: 'defend', table: [{ attack: card('6'), defense: null }, { attack: card('8', '♣'), defense: null }] });
  h.playDefense(0, h.state.players[0].hand[0]); h.tick(620); assert.equal(h.state.players[0].out, false); assert.equal(h.nodes.get('take-button').disabled, false);
  h.takeTable(0); h.tick(1555); assert.equal(h.state.players[0].hand.length, 3); assert.equal(h.state.players[0].out, false);
});

test('successful defender attacks next and refills last', () => {
  const h = harness(); const stock = ['2', '3', '4', '5', '6', '7'].map(rank => card(rank, '♦'));
  position(h, { hands: [[card('10')], [card('9')], [card('8')]], attacker: 1, defender: 0, table: [{ attack: card('6'), defense: card('7') }], deck: stock });
  h.finishRound(true); h.tick(1520); assert.equal(h.state.attacker, 0); assert.equal(h.state.players[1].hand.length, 6); assert.equal(h.state.players[2].hand.length, 2); assert.equal(h.state.players[0].hand.length, 1);
});

test('seeded full games preserve cards and finish across player counts, levels and variants', () => {
  for (const [size, count, level, variant] of [[24, 8, 10, 'transfer'], [36, 4, 1, 'throw-in'], [36, 4, 10, 'transfer'], [52, 6, 7, 'throw-in'], [24, 2, 10, 'transfer']]) {
    const h = harness({ motion: true });
    h.nodes.get('deck-size').value = String(size); h.nodes.get('player-count').value = String(count); h.nodes.get('bot-level').value = String(level); h.nodes.get('variant').value = variant;
    let seed = size * 123 + count * 23 + level;
    h.rng(() => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 4294967296; });
    h.startGame(); let steps = 0;
    while (h.state.phase !== 'finished' && steps++ < 1500) {
      const cards = [...h.state.deck, ...h.state.discard, ...h.allTableCards(), ...h.state.players.flatMap(p => p.hand)];
      assert.equal(cards.length, size); assert.equal(new Set(cards.map(c => c.id)).size, size);
      if (h.state.pending || h.state.busy) { h.tick(20000); continue; }
      assert.equal(h.state.active, 0, `bot must have a scheduled action: ${h.state.phase}`);
      const hand = h.state.players[0].hand;
      if (h.state.phase === 'defend') {
        const defense = hand.find(c => h.canDefend(c, h.firstUncovered().attack));
        const transfer = hand.find(c => h.canTransfer(c));
        if (defense) h.playDefense(0, defense); else if (transfer) h.transfer(0, transfer); else h.takeTable(0);
      } else {
        const playable = hand.find(h.canAttack);
        if (playable) h.playAttack(0, playable); else h.pass(0);
      }
    }
    assert.equal(h.state.phase, 'finished', `${size}/${count}/${level}/${variant} finished within bound`);
    assert.equal(h.state.stats.games, 1); assert.equal(h.state.pending, null); assert.equal(h.state.flights.size, 0);
  }
});
