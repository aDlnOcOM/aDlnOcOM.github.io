// Управляет правилами «Дурака», настройками партии, отрисовкой карт и ходами ИИ-соперников.
(() => {
  const SUITS = ["♠", "♥", "♦", "♣"];
  const RED_SUITS = new Set(["♥", "♦"]);
  const RANKS = {
    24: ["9", "10", "J", "Q", "K", "A"],
    36: ["6", "7", "8", "9", "10", "J", "Q", "K", "A"],
    52: ["2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K", "A"]
  };
  const RANK_VALUE = { "2": 2, "3": 3, "4": 4, "5": 5, "6": 6, "7": 7, "8": 8, "9": 9, "10": 10, J: 11, Q: 12, K: 13, A: 14 };
  const AI_LEVELS = [
    { name: "Новичок", throwChance: 0.18, trumpPenalty: 4, transferBias: 0, reserve: 0 },
    { name: "Осторожный", throwChance: 0.25, trumpPenalty: 7, transferBias: 0.08, reserve: 0 },
    { name: "Любитель", throwChance: 0.32, trumpPenalty: 9, transferBias: 0.12, reserve: 1 },
    { name: "Игрок клуба", throwChance: 0.38, trumpPenalty: 12, transferBias: 0.18, reserve: 1 },
    { name: "Опытный", throwChance: 0.46, trumpPenalty: 16, transferBias: 0.26, reserve: 1 },
    { name: "Тактик", throwChance: 0.54, trumpPenalty: 20, transferBias: 0.35, reserve: 1 },
    { name: "Мастер", throwChance: 0.62, trumpPenalty: 24, transferBias: 0.46, reserve: 2 },
    { name: "Эксперт", throwChance: 0.68, trumpPenalty: 29, transferBias: 0.58, reserve: 2 },
    { name: "Гроссмейстер", throwChance: 0.74, trumpPenalty: 34, transferBias: 0.7, reserve: 2 },
    { name: "Непобедимый", throwChance: 0.82, trumpPenalty: 40, transferBias: 0.88, reserve: 3 }
  ];
  const STATS_KEY = "durak-player-stats-v1";

  const state = {
    config: null,
    deck: [],
    trumpCard: null,
    trumpSuit: null,
    handLimit: 6,
    players: [],
    attacker: 0,
    defender: 1,
    active: 0,
    phase: "setup",
    table: [],
    discard: [],
    throwQueue: [],
    throwCursor: 0,
    round: 1,
    selectedCardId: null,
    log: [],
    botTimer: null,
    stats: { games: 0, wins: 0, losses: 0, draws: 0 },
    result: null,
    nextPlace: 1,
    roundExits: [],
    busy: false,
    paused: false,
    pending: null,
    session: 0,
    flights: new Set(),
    motions: new Set(),
    resolveText: "",
    keyboardInput: false,
    humanReady: false
  };

  const $ = id => document.getElementById(id);
  const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const PACES = { calm: 2000, normal: 1400, brisk: 950 };

  function stopped() { return state.paused || document.hidden; }

  // One cancellable continuation owns the turn, including animation and round transitions.
  function armStep() {
    clearTimeout(state.botTimer);
    state.botTimer = null;
    if (!state.pending || stopped()) return;
    const pending = state.pending, session = state.session;
    state.botTimer = setTimeout(() => {
      state.botTimer = null;
      if (session !== state.session || state.pending !== pending || stopped()) return;
      state.pending = null;
      pending.callback();
    }, pending.delay);
  }

  function queueStep(callback, delay) {
    state.pending = { callback, delay };
    armStep();
  }

  function cancelActivity() {
    state.session += 1;
    clearTimeout(state.botTimer);
    state.botTimer = null;
    state.pending = null;
    for (const flight of [...state.flights, ...state.motions]) flight.finish();
    state.busy = false;
  }

  function setPaused(paused) {
    state.paused = paused;
    for (const flight of [...state.flights, ...state.motions]) {
      if (stopped()) flight.pause();
      else flight.resume();
    }
    armStep();
    if (state.config && !["setup", "finished"].includes(state.phase)) renderStatus();
  }

  function createDeck(size) {
    return RANKS[size].flatMap(rank => SUITS.map(suit => ({ id: `${rank}-${suit}`, rank, suit })));
  }

  function shuffle(cards) {
    const result = [...cards];
    for (let index = result.length - 1; index > 0; index -= 1) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [result[index], result[randomIndex]] = [result[randomIndex], result[index]];
    }
    return result;
  }

  function cardValue(card) { return RANK_VALUE[card.rank]; }
  function isTrump(card) { return card.suit === state.trumpSuit; }
  function sameRank(first, second) { return first.rank === second.rank; }
  function playerName(index) { return state.players[index]?.name || "Игрок"; }
  function humanIndex() { return 0; }
  function isHuman(index) { return index === humanIndex(); }
  function activePlayers() { return state.players.map((player, index) => ({ player, index })).filter(({ player }) => !player.out && player.hand.length > 0); }
  function placeLabel(place) { return `${place}-е место`; }

  function sortHand(hand) {
    return [...hand].sort((first, second) => {
      const trumpOrder = Number(isTrump(first)) - Number(isTrump(second));
      return trumpOrder || cardValue(first) - cardValue(second) || SUITS.indexOf(first.suit) - SUITS.indexOf(second.suit);
    });
  }

  function log(message) {
    state.log.unshift(message);
    state.log = state.log.slice(0, 10);
  }

  function getConfig() {
    return {
      deckSize: Number($("deck-size").value),
      variant: $("variant").value,
      throwerScope: $("thrower-scope").value,
      fairPlay: $("fair-play").value,
      finishRule: $("finish-rule").value,
      playerCount: Number($("player-count").value),
      botLevel: Number($("bot-level").value)
    };
  }

  function restoreStats() {
    try {
      const saved = JSON.parse(localStorage.getItem(STATS_KEY) || "{}");
      state.stats = { ...state.stats, ...Object.fromEntries(Object.entries(saved).filter(([, value]) => Number.isInteger(value) && value >= 0)) };
    } catch {
      // Статистика необязательна для запуска партии.
    }
  }

  function saveStats() {
    try {
      localStorage.setItem(STATS_KEY, JSON.stringify(state.stats));
    } catch {
      // В приватном режиме браузер может запретить сохранение.
    }
  }

  function drawCard(player) {
    const card = state.deck.pop();
    if (card) player.hand.push(card);
  }

  function drawToLimit(startIndex) {
    for (let offset = 0; offset < state.players.length; offset += 1) {
      const player = state.players[(startIndex + offset) % state.players.length];
      if (player.out) continue;
      while (player.hand.length < state.handLimit && state.deck.length) drawCard(player);
      player.hand = sortHand(player.hand);
    }
  }

  function lowestTrumpOwner() {
    let best = null;
    state.players.forEach((player, index) => {
      player.hand.filter(isTrump).forEach(card => {
        if (!best || cardValue(card) < cardValue(best.card)) best = { index, card };
      });
    });
    return best?.index ?? 0;
  }

  function nextPlayerWithCards(fromIndex) {
    for (let step = 1; step <= state.players.length; step += 1) {
      const index = (fromIndex + step) % state.players.length;
      if (!state.players[index].out && state.players[index].hand.length) return index;
    }
    return fromIndex;
  }

  function startGame() {
    cancelActivity();
    state.paused = false;
    state.config = getConfig();
    state.deck = shuffle(createDeck(state.config.deckSize));
    state.trumpCard = state.deck[0];
    state.trumpSuit = state.trumpCard.suit;
    state.handLimit = Math.min(6, Math.floor(state.config.deckSize / state.config.playerCount));
    state.players = Array.from({ length: state.config.playerCount }, (_, index) => ({
      id: index,
      name: index === 0 ? "Вы" : `Бот ${index}`,
      hand: [],
      out: false,
      place: null
    }));
    state.table = [];
    state.discard = [];
    state.log = [];
    state.round = 1;
    state.selectedCardId = null;
    state.result = null;
    state.nextPlace = 1;
    state.roundExits = [];
    drawToLimit(0);
    state.attacker = lowestTrumpOwner();
    state.defender = nextPlayerWithCards(state.attacker);
    state.active = state.attacker;
    state.phase = "attack";
    log(`Козырь: ${cardLabel(state.trumpCard)}. Первым атакует ${playerName(state.attacker)}.`);
    $("setup-screen").hidden = true;
    $("game-screen").hidden = false;
    $("game-screen").inert = false;
    $("result-modal").hidden = true;
    render();
    continueGame();
  }

  function allTableCards() {
    return state.table.flatMap(pair => pair.defense ? [pair.attack, pair.defense] : [pair.attack]);
  }

  function tableRanks() {
    return new Set(allTableCards().map(card => card.rank));
  }

  function firstUncovered() {
    return state.table.find(pair => !pair.defense);
  }

  function maximumAttacks() {
    return Math.min(state.handLimit, state.players[state.defender].hand.length + state.table.filter(pair => pair.defense).length);
  }

  function canAttack(card) {
    if (state.table.length >= maximumAttacks()) return false;
    return state.table.length === 0 || tableRanks().has(card.rank);
  }

  function canDefend(card, attack) {
    if (sameRank(card, attack)) return false;
    if (card.suit === attack.suit) return cardValue(card) > cardValue(attack);
    return isTrump(card) && !isTrump(attack);
  }

  function canTransfer(card, defenderIndex = state.defender) {
    if (state.config.variant !== "transfer" || state.phase !== "defend" || !state.table.length) return false;
    if (state.table.some(pair => pair.defense)) return false;
    if (!state.table.every(pair => pair.attack.rank === card.rank)) return false;
    const nextDefender = nextPlayerWithCards(defenderIndex);
    return nextDefender !== defenderIndex && state.players[nextDefender].hand.length >= state.table.length + 1;
  }

  function removeCard(index, cardId) {
    const hand = state.players[index].hand;
    const position = hand.findIndex(card => card.id === cardId);
    return position >= 0 ? hand.splice(position, 1)[0] : null;
  }

  function registerExit(index) {
    const player = state.players[index];
    if (state.deck.length || player.out || player.hand.length) return false;
    player.out = true;
    player.place = state.nextPlace;
    state.nextPlace += 1;
    state.roundExits.push(index);
    log(`${playerName(index)} выходит из партии: ${placeLabel(player.place)}.`);
    return true;
  }

  function visibleRect(rect, fallback) {
    const isVisible = rect && rect.right > 0 && rect.left < window.innerWidth && rect.bottom > 0 && rect.top < window.innerHeight;
    return isVisible ? rect : fallback;
  }

  function cardFlightSource(card, index) {
    if (isHuman(index)) {
      const cardNode = [...$("human-hand").querySelectorAll("[data-card-id]")].find(node => node.dataset.cardId === card.id);
      return visibleRect(cardNode?.getBoundingClientRect(), $("human-hand").getBoundingClientRect());
    }
    const opponent = $("opponents").querySelector(`[data-player-index="${index}"]`);
    return visibleRect(opponent?.getBoundingClientRect(), $("opponents").getBoundingClientRect());
  }

  function flyCard(card, source, target, origin, coveredNode, delay = 0, shrink = false) {
    if (reducedMotion() || !source?.width || !target?.width) return;
    const flight = cardElement(card), width = shrink ? source.width : target.width, height = shrink ? source.height : target.height;
    const startX = source.left + source.width / 2, startY = source.top + source.height / 2;
    const dx = target.left + target.width / 2 - startX, dy = target.top + target.height / 2 - startY;
    flight.classList.add("card-flight");
    flight.dataset.origin = origin;
    flight.setAttribute("aria-hidden", "true");
    Object.assign(flight.style, { left: `${startX - width / 2}px`, top: `${startY - height / 2}px`, width: `${width}px`, height: `${height}px` });
    document.body.appendChild(flight);
    coveredNode.style.visibility = "hidden";
    let watchdog, done = false;
    const record = { animation: null, pause() {
      clearTimeout(watchdog);
      record.animation?.pause();
    }, resume() {
      record.animation?.play();
      clearTimeout(watchdog);
      if (!done) watchdog = setTimeout(record.finish, delay + 700);
    }, finish() {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      record.animation?.cancel();
      flight.remove();
      // Removed cards must not blink back onto the table between landing and round commit.
      coveredNode.style.visibility = shrink ? "hidden" : "";
      state.flights.delete(record);
    } };
    state.flights.add(record);
    const frames = Array.from({ length: 17 }, (_, index) => {
      const t = index / 16, lift = Math.min(24, Math.hypot(dx, dy) * .08);
      return { offset: t, transform: `translate(${dx * t}px, ${dy * t - 4 * lift * t * (1 - t)}px) scale(${shrink ? 1 - .35 * t : 1})`, opacity: shrink ? 1 - .7 * t : 1 };
    });
    if (typeof flight.animate === "function") {
      record.animation = flight.animate(frames, { duration: 480, delay, easing: "cubic-bezier(.22,.72,.2,1)", fill: "both" });
      record.animation.addEventListener("finish", record.finish, { once: true });
      record.animation.addEventListener("cancel", record.finish, { once: true });
    } else {
      // Without Web Animations show the settled card, never a teleporting duplicate.
      record.finish();
    }
    // Cleanup protection for interrupted browser animations; game state uses queueStep only.
    if (!done) watchdog = setTimeout(record.finish, delay + 700);
  }

  function animatePlayedCard(card, index, source) {
    const destination = [...$("table").querySelectorAll(".card")].find(node => node.dataset.cardId === card.id);
    if (destination) flyCard(card, source, destination.getBoundingClientRect(), isHuman(index) ? "human" : "bot", destination);
  }

  function animateTableCleanup(defended) {
    const destination = defended ? $("discard-stack") : isHuman(state.defender) ? $("human-hand") : $("opponents").querySelector(`[data-player-index="${state.defender}"]`);
    const target = destination.getBoundingClientRect();
    [...$("table").querySelectorAll(".card")].forEach((source, index) => {
      const card = allTableCards().find(item => item.id === source.dataset.cardId);
      flyCard(card, source.getBoundingClientRect(), target, "cleanup", source, index * 35, true);
    });
  }

  function settlePlay(card, index, source, after) {
    state.busy = true;
    render();
    animatePlayedCard(card, index, source);
    queueStep(() => {
      for (const flight of [...state.flights]) flight.finish();
      state.busy = false;
      after();
      render();
    }, reducedMotion() ? 300 : 620);
  }

  function playAttack(index, card) {
    if (state.busy || stopped() || !["attack", "throw"].includes(state.phase) || index !== state.active || !canAttack(card)) return;
    const source = cardFlightSource(card, index);
    const played = removeCard(index, card.id);
    if (!played) return;
    state.table.push({ attack: played, defense: null });
    state.selectedCardId = null;
    log(`${playerName(index)} подкидывает ${cardLabel(played)}.`);
    state.phase = "defend";
    state.active = state.defender;
    settlePlay(card, index, source, continueGame);
  }

  function playDefense(index, card) {
    const attack = firstUncovered();
    if (state.busy || stopped() || index !== state.defender || state.phase !== "defend" || !attack || !canDefend(card, attack.attack)) return;
    const source = cardFlightSource(card, index);
    const played = removeCard(index, card.id);
    if (!played) return;
    attack.defense = played;
    state.selectedCardId = null;
    log(`${playerName(index)} отбивается картой ${cardLabel(played)}.`);
    settlePlay(card, index, source, () => {
      if (firstUncovered()) continueGame();
      else if (state.table.length >= maximumAttacks()) finishRound(true);
      else beginThrowing();
    });
  }

  function transfer(index, card) {
    if (state.busy || stopped() || index !== state.defender || !canTransfer(card, index)) return;
    const source = cardFlightSource(card, index);
    const played = removeCard(index, card.id);
    if (!played) return;
    const previousDefender = state.defender;
    state.table.push({ attack: played, defense: null });
    state.attacker = previousDefender;
    state.defender = nextPlayerWithCards(previousDefender);
    state.active = state.defender;
    state.phase = "defend";
    state.selectedCardId = null;
    log(`${playerName(previousDefender)} переводит ${cardLabel(played)} на ${playerName(state.defender)}.`);
    settlePlay(card, index, source, continueGame);
  }

  function buildThrowQueue() {
    if (state.config.throwerScope === "neighbors") return [state.attacker].filter(index => index !== state.defender && state.players[index].hand.length);
    const queue = [];
    for (let step = 0; step < state.players.length; step += 1) {
      const index = (state.attacker + step) % state.players.length;
      if (index !== state.defender && state.players[index].hand.length) queue.push(index);
    }
    return queue;
  }

  function beginThrowing() {
    if (firstUncovered()) return;
    state.throwQueue = buildThrowQueue();
    state.throwCursor = 0;
    advanceThrower();
  }

  function advanceThrower() {
    while (state.throwCursor < state.throwQueue.length) {
      const index = state.throwQueue[state.throwCursor];
      if (state.players[index].hand.some(canAttack)) {
        state.active = index;
        state.phase = "throw";
        render();
        continueGame();
        return;
      }
      state.throwCursor += 1;
    }
    finishRound(true);
  }

  function pass(index) {
    if (state.busy || stopped() || index !== state.active || state.phase !== "throw") return;
    log(`${playerName(index)} пасует.`);
    state.throwCursor += 1;
    advanceThrower();
  }

  function takeTable(index) {
    if (state.busy || stopped() || index !== state.defender || state.phase !== "defend") return;
    log(`${playerName(index)} берёт ${allTableCards().length} карт.`);
    finishRound(false);
  }

  function finishRound(defended) {
    if (state.phase === "resolve") return;
    state.busy = true;
    state.phase = "resolve";
    state.active = -1;
    state.resolveText = defended ? "Бито. Карты уходят в сброс." : `${playerName(state.defender)} забирает карты со стола.`;
    render();
    queueStep(() => {
      animateTableCleanup(defended);
      queueStep(() => {
        for (const flight of [...state.flights]) flight.finish();
        completeRound(defended);
      }, reducedMotion() ? 300 : 550 + allTableCards().length * 35);
    }, 900);
  }

  function completeRound(defended) {
    const oldAttacker = state.attacker, oldDefender = state.defender;
    if (defended) {
      state.discard.push(...allTableCards());
    } else {
      state.players[oldDefender].hand.push(...allTableCards());
    }
    state.table = [];
    // Refill the attacking side first and the defender last.
    for (let offset = 0; offset < state.players.length; offset += 1) {
      const index = (oldAttacker + offset) % state.players.length;
      if (index === oldDefender || state.players[index].out) continue;
      while (state.players[index].hand.length < state.handLimit && state.deck.length) drawCard(state.players[index]);
    }
    while (state.players[oldDefender].hand.length < state.handLimit && state.deck.length) drawCard(state.players[oldDefender]);
    state.players.forEach(player => { player.hand = sortHand(player.hand); });
    for (let offset = 0; offset < state.players.length; offset += 1) registerExit((oldAttacker + offset) % state.players.length);
    state.busy = false;
    state.attacker = defended ? oldDefender : nextPlayerWithCards(oldDefender);
    if (state.players[state.attacker].out) state.attacker = nextPlayerWithCards(state.attacker);
    if (checkGameOver()) return;
    state.roundExits = [];
    state.defender = nextPlayerWithCards(state.attacker);
    state.active = state.attacker;
    state.phase = "attack";
    state.round += 1;
    log(defended ? `${playerName(state.attacker)} начинает новый раунд.` : `${playerName(state.attacker)} продолжает атаку.`);
    render();
    continueGame();
  }

  function checkGameOver() {
    if (state.deck.length) return false;
    if (state.config.finishRule === "draw" && state.roundExits.length > 1) {
      const names = state.roundExits.map(playerName).join(" и ");
      finishGame({ type: "draw", copy: `${names} завершили раунд без карт одновременно.` });
      return true;
    }
    const human = state.players[humanIndex()];
    if (human.out) {
      const winner = human.place <= 3;
      finishGame({
        type: winner ? "win" : "loss",
        copy: winner ? `У вас закончились карты. Вы заняли ${placeLabel(human.place)}!` : `Вы заняли ${placeLabel(human.place)}. В этой партии в зачёт идут только первые три места.`
      });
      return true;
    }
    const remaining = activePlayers();
    if (remaining.length > 1) return false;
    if (!remaining.length) finishGame({ type: "draw", copy: "После окончания колоды карт не осталось ни у одного игрока." });
    else finishGame({ type: "loss", copy: "Все соперники вышли из партии, а карты остались только у вас. Вы — дурак." });
    return true;
  }

  function finishGame(result) {
    cancelActivity();
    state.phase = "finished";
    state.active = -1;
    state.result = result;
    state.stats.games += 1;
    if (result.type === "win") state.stats.wins += 1;
    if (result.type === "loss") state.stats.losses += 1;
    if (result.type === "draw") state.stats.draws += 1;
    saveStats();
    log(result.type === "win" ? "Победа игрока." : result.type === "loss" ? "Игрок остался дураком." : "Партия завершилась ничьёй.");
    render();
    showResult();
  }

  function showResult() {
    const modal = $("result-modal");
    const titles = { win: "Победа!", loss: "Вы — дурак", draw: "Ничья" };
    $("result-kicker").textContent = state.result.type === "win" ? "Карты закончились" : "Партия завершена";
    $("result-title").textContent = titles[state.result.type];
    $("result-copy").textContent = state.result.copy;
    $("result-wins").textContent = state.stats.wins;
    $("result-games").textContent = state.stats.games;
    modal.hidden = false;
    $("game-screen").inert = true;
    $("play-again").focus();
  }

  function profile() { return AI_LEVELS[state.config.botLevel - 1]; }

  function sameRankSupport(player, card) {
    return player.hand.filter(candidate => candidate.id !== card.id && candidate.rank === card.rank).length;
  }

  function humanPressure() {
    return state.players[0]?.out ? 0 : (state.config.botLevel - 1) / 9;
  }

  function throwProbability(index) {
    if (!state.deck.length && state.players[index].hand.length === 1) return 1;
    const base = profile().throwChance, focus = humanPressure();
    return isHuman(state.defender) ? Math.min(.98, base + .16 * focus) : base * (1 - .85 * focus);
  }

  function transferProbability(index) {
    const base = profile().transferBias, focus = humanPressure();
    return isHuman(nextPlayerWithCards(index)) ? base + (1 - base) * focus : base * (1 - .85 * focus);
  }

  function attackScore(card, level, player) {
    const trumpCost = isTrump(card) ? level.trumpPenalty : 0;
    const tableBonus = state.table.length ? (tableRanks().has(card.rank) ? -12 : 0) : 0;
    const supportBonus = sameRankSupport(player, card) * Math.max(0, state.config.botLevel - 3) * -4;
    // Only the bot's hand and public cards/counts inform pressure; no hidden hands or deck faces.
    const known = [...state.discard, ...allTableCards()].filter(candidate => candidate.rank === card.rank).length;
    const focus = humanPressure();
    const targetBias = isHuman(state.defender)
      ? -focus * (sameRankSupport(player, card) * 12 + cardValue(card) * (state.players[0].hand.length <= 2 ? 10 : 4))
      : focus * (isTrump(card) ? 35 : cardValue(card) * 2);
    const hesitation = Math.random() * (11 - state.config.botLevel) * 7;
    return cardValue(card) * 8 + trumpCost + tableBonus + supportBonus + known * level.reserve + targetBias + hesitation;
  }

  function defenseScore(card, attack, level) {
    const trumpCost = isTrump(card) && !isTrump(attack) ? level.trumpPenalty : 0;
    const reserveCost = isTrump(card) && state.players[state.defender].hand.filter(isTrump).length <= level.reserve ? 90 : 0;
    return cardValue(card) * 8 + trumpCost + reserveCost;
  }

  function bestCard(cards, scorer) {
    return cards.map(card => ({ card, score: scorer(card) })).sort((a, b) => a.score - b.score)[0]?.card || null;
  }

  function botMove() {
    const index = state.active;
    if (state.busy || stopped() || !["attack", "throw", "defend"].includes(state.phase) || isHuman(index) || !state.players[index]) return;
    const bot = state.players[index];
    const level = profile();
    if (state.phase === "attack" || state.phase === "throw") {
      const options = bot.hand.filter(canAttack);
      if (!options.length) { if (state.phase === "throw") pass(index); return; }
      if (state.phase === "throw" && Math.random() >= throwProbability(index)) { pass(index); return; }
      const card = bestCard(options, option => attackScore(option, level, bot));
      playAttack(index, card);
      return;
    }
    if (state.phase === "defend") {
      const attack = firstUncovered();
      if (!attack) { beginThrowing(); return; }
      const defenses = bot.hand.filter(card => canDefend(card, attack.attack));
      const transfers = bot.hand.filter(card => canTransfer(card, index));
      const shouldTransfer = transfers.length && (defenses.length === 0 || Math.random() < transferProbability(index));
      if (shouldTransfer) { transfer(index, bestCard(transfers, card => attackScore(card, level, bot))); return; }
      if (defenses.length) { playDefense(index, bestCard(defenses, card => defenseScore(card, attack.attack, level))); return; }
      takeTable(index);
    }
  }

  function continueGame() {
    if (state.busy || state.pending || !["attack", "throw", "defend"].includes(state.phase) || isHuman(state.active)) return;
    const phase = state.phase, index = state.active;
    const base = PACES[$("bot-pace").value] || PACES.normal;
    const delay = base + Math.floor(Math.random() * 350) + (isHuman(state.defender) ? 250 : 0);
    queueStep(() => { if (state.phase === phase && state.active === index) botMove(); }, delay);
    renderStatus();
  }

  function cardLabel(card) { return `${card.rank}${card.suit}`; }

  function cardElement(card, options = {}) {
    const element = document.createElement(options.button ? "button" : "div");
    element.className = `card${RED_SUITS.has(card.suit) ? " red" : ""}${options.playable ? " playable" : ""}${options.selected ? " selected" : ""}`;
    if (options.button) element.type = "button";
    if (options.disabled) element.disabled = true;
    element.setAttribute("aria-label", cardLabel(card));
    element.dataset.cardId = card.id;
    element.innerHTML = `<span class="card-rank">${card.rank}</span><span class="card-suit">${card.suit}</span><span class="card-corner">${card.rank}</span>`;
    return element;
  }

  function humanCanUse(card) {
    if (state.busy || stopped() || state.active !== humanIndex()) return false;
    if (state.phase === "attack" || state.phase === "throw") return canAttack(card);
    if (state.phase === "defend") return Boolean(firstUncovered() && (canDefend(card, firstUncovered().attack) || canTransfer(card)));
    return false;
  }

  function onHumanCard(card) {
    if (!humanCanUse(card)) return;
    if (state.phase === "attack" || state.phase === "throw") { playAttack(humanIndex(), card); return; }
    const attack = firstUncovered();
    if (canDefend(card, attack.attack)) { playDefense(humanIndex(), card); return; }
    if (canTransfer(card)) { state.selectedCardId = card.id; render(); }
  }

  function statusText() {
    if (state.paused) return "Пауза. Нажмите «Продолжить», когда будете готовы.";
    if (state.phase === "resolve") return state.resolveText;
    if (state.busy) return state.log[0] || "Карта разыгрывается…";
    if (state.phase === "finished") return state.log[0] || "Партия завершена.";
    if (isHuman(state.active)) {
      if (state.selectedCardId) return "Карта для перевода выбрана. Нажмите «Перевести».";
      if (state.phase === "attack") return "Ваш ход: выберите карту для атаки.";
      if (state.phase === "defend") return firstUncovered() ? `Ваш ход: отбейте ${cardLabel(firstUncovered().attack)} или возьмите карты.` : "Все карты отбиты. Проверяем подкидывание…";
      return "Ваш ход: подкиньте карту или нажмите «Пас».";
    }
    const target = isHuman(state.defender) ? "на вас" : `на ${playerName(state.defender)}`;
    return state.phase === "defend" ? `${playerName(state.active)} думает, как отбиться…` : `${playerName(state.active)} обдумывает ${state.phase === "throw" ? "подкидывание" : "атаку"} ${target}…`;
  }

  function ruleSummary() {
    const variant = state.config.variant === "transfer" ? "переводной" : "подкидной";
    const throwers = state.config.throwerScope === "all" ? "подкидывают все" : "подкидывают соседи";
    const mode = state.config.fairPlay === "tricks" ? "с хитростями" : "честная игра";
    return `${state.config.deckSize} карт · ${variant} · ${throwers} · ${mode} · ИИ ${state.config.botLevel}: ${profile().name} · приоритет человека ${Math.round(humanPressure() * 100)}%`;
  }

  function setMarkup(node, markup) {
    if (node.savedMarkup === markup) return;
    node.innerHTML = markup;
    node.savedMarkup = markup;
  }

  function syncChildren(parent, items, keyOf, create, update) {
    const existing = new Map([...parent.children].map(node => [node.renderKey, node]));
    const desired = new Set(items.map(keyOf));
    for (const node of [...parent.children]) if (!desired.has(node.renderKey)) node.remove();
    items.forEach((item, index) => {
      const key = keyOf(item), node = existing.get(key) || create(item);
      node.renderKey = key;
      update(node, item);
      if (parent.children[index] !== node) parent.insertBefore(node, parent.children[index] || null);
    });
  }

  function animateHandLayout(node, frames) {
    if (reducedMotion() || stopped() || typeof node.animate !== "function") return;
    let done = false, watchdog;
    const animation = node.animate(frames, { duration: 280, easing: "cubic-bezier(.2,.7,.2,1)", fill: "both" });
    const motion = { finish() {
      if (done) return;
      done = true;
      clearTimeout(watchdog);
      animation.cancel();
      state.motions.delete(motion);
    }, pause() { clearTimeout(watchdog); animation.pause(); }, resume() {
      animation.play(); watchdog = setTimeout(motion.finish, 500);
    } };
    state.motions.add(motion);
    animation.addEventListener("finish", motion.finish, { once: true });
    animation.addEventListener("cancel", motion.finish, { once: true });
    watchdog = setTimeout(motion.finish, 500);
  }

  function renderOpponents() {
    const area = $("opponents");
    syncChildren(area, state.players.slice(1), player => player.id, () => document.createElement("div"), (item, player) => {
      const actualIndex = player.id;
      item.className = `opponent${player.out ? " out" : ""}${actualIndex === state.active ? " active" : ""}${actualIndex === state.defender ? " defender" : ""}`;
      item.dataset.playerIndex = actualIndex;
      const status = player.out ? `${placeLabel(player.place)} · вышел из игры` : `${player.hand.length} карт${actualIndex === state.active && !state.busy ? " · думает…" : ""}`;
      setMarkup(item, `<span class="opponent-name">${player.name}</span><span class="opponent-meta">${status}</span>`);
    });
  }

  function renderTable() {
    const table = $("table");
    syncChildren(table, state.table, pair => pair.attack.id, () => {
      const battle = document.createElement("div");
      battle.className = "battle-pair";
      return battle;
    }, (battle, pair) => {
      syncChildren(battle, pair.defense ? [pair.attack, pair.defense] : [pair.attack], card => card.id, card => cardElement(card), () => {});
    });
    $("table-empty").hidden = Boolean(state.table.length);
  }

  function renderHand() {
    const hand = $("human-hand");
    const human = state.players[humanIndex()];
    if (human.out) {
      syncChildren(hand, [], card => card.id, () => null, () => {});
      $("hand-counter").textContent = placeLabel(human.place);
      return;
    }
    const changed = [...hand.children].map(node => node.renderKey).join() !== human.hand.map(card => card.id).join();
    const previous = changed ? new Map([...hand.children].map(node => [node.renderKey, node.getBoundingClientRect()])) : null;
    const scrollLeft = hand.scrollLeft;
    if (changed) for (const motion of [...state.motions]) motion.finish();
    syncChildren(hand, human.hand, card => card.id, card => {
      const element = cardElement(card, { button: true });
      // Lookup by ID avoids keeping card objects from an earlier game in reused nodes.
      element.addEventListener("click", () => {
        const current = state.players[0].hand.find(item => item.id === card.id);
        if (current) onHumanCard(current);
      });
      return element;
    }, (element, card) => {
      const playable = humanCanUse(card);
      element.disabled = !playable;
      element.classList.toggle("playable", playable);
      element.classList.toggle("selected", state.selectedCardId === card.id);
      element.setAttribute("aria-pressed", String(state.selectedCardId === card.id));
    });
    hand.scrollLeft = scrollLeft;
    if (changed && previous.size) for (const node of hand.children) {
      const from = previous.get(node.renderKey), to = node.getBoundingClientRect();
      if (from) {
        const dx = from.left - to.left, dy = from.top - to.top;
        if (Math.abs(dx) + Math.abs(dy) > .5) animateHandLayout(node, [{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }]);
      } else animateHandLayout(node, [{ opacity: 0, translate: "0px 10px" }, { opacity: 1, translate: "0px 0px" }]);
    }
    $("hand-counter").textContent = `${human.hand.length} карт`;
  }

  function renderActions() {
    const humanTurn = !state.busy && !stopped() && state.active === humanIndex();
    const selected = state.players[humanIndex()].hand.find(card => card.id === state.selectedCardId);
    $("pass-button").disabled = !(humanTurn && state.phase === "throw");
    $("take-button").disabled = !(humanTurn && state.phase === "defend");
    $("transfer-button").disabled = !(humanTurn && state.phase === "defend" && selected && canTransfer(selected));
    $("transfer-button").hidden = state.config.variant !== "transfer";
  }

  function renderStatus() {
    const message = statusText();
    if ($("status").textContent !== message) $("status").textContent = message;
    $("status").classList.toggle("your-turn", !state.busy && !stopped() && isHuman(state.active));
    $("pause-button").textContent = state.paused ? "Продолжить" : "Пауза";
    $("pause-button").setAttribute("aria-pressed", String(state.paused));
    $("pause-button").disabled = state.phase === "finished";
    $("human-hand").setAttribute("aria-busy", String(state.busy));
    for (const node of $("human-hand").querySelectorAll("[data-card-id]")) {
      const card = state.players[0].hand.find(item => item.id === node.dataset.cardId);
      node.disabled = !card || !humanCanUse(card);
      node.classList.toggle("playable", !node.disabled);
    }
    renderActions();
    renderHint();
    const ready = !state.busy && !stopped() && isHuman(state.active);
    if (ready && !state.humanReady && state.keyboardInput) {
      const focusTarget = [...$("human-hand").querySelectorAll("[data-card-id]")].find(node => !node.disabled)
        || [$("take-button"), $("pass-button")].find(node => !node.disabled);
      focusTarget?.focus({ preventScroll: true });
    }
    state.humanReady = ready;
  }

  function renderHint() {
    const hint = $("hint");
    if (state.config.fairPlay !== "tricks" || state.phase === "finished") { hint.hidden = true; return; }
    const human = state.players[humanIndex()];
    const playable = human.hand.filter(humanCanUse);
    hint.hidden = false;
    if (state.busy || stopped() || !isHuman(state.active)) { hint.textContent = "Подсказки появятся в ваш ход."; return; }
    hint.textContent = playable.length ? `Хитрость: доступно ходов — ${playable.length}.` : "Хитрость: подходящей карты нет.";
  }

  function renderTrumpCard() {
    const container = $("trump-card");
    if (!state.trumpCard) {
      setMarkup(container, "Козырь");
      return;
    }
    const red = RED_SUITS.has(state.trumpCard.suit) ? " red" : "";
    container.setAttribute("aria-label", `Козырь: ${cardLabel(state.trumpCard)}`);
    setMarkup(container, `<span>Козырь</span><span class="trump-card-face${red}"><span class="trump-rank">${state.trumpCard.rank}</span><span class="trump-suit">${state.trumpCard.suit}</span></span>`);
  }

  function renderDeckStack() {
    const stack = $("deck-stack");
    const empty = state.deck.length === 0;
    stack.classList.toggle("empty", empty);
    stack.setAttribute("aria-label", empty ? "Колода пуста" : `В колоде ${state.deck.length} карт`);
    setMarkup(stack, empty ? `<span class="deck-empty">Колода<br>пуста</span>` : `<span class="deck-back" aria-hidden="true"><span class="deck-count">${state.deck.length}</span></span>`);
  }

  function renderDiscardStack() {
    const stack = $("discard-stack");
    const empty = state.discard.length === 0;
    stack.classList.toggle("empty", empty);
    stack.setAttribute("aria-label", empty ? "Стопка бито пуста" : `В стопке бито ${state.discard.length} карт`);
    setMarkup(stack, empty ? `<span class="discard-empty">Пока<br>пусто</span>` : `<span class="discard-back" aria-hidden="true"><span class="discard-count">${state.discard.length}</span></span>`);
  }

  function render() {
    $("round-label").textContent = `Раунд ${state.round}`;
    $("deck-counter").textContent = `Колода: ${state.deck.length}`;
    $("win-counter").textContent = `Победы: ${state.stats.wins}`;
    const humanPlace = state.players[humanIndex()]?.place;
    $("place-counter").textContent = humanPlace ? `Место: ${humanPlace}` : "Место: —";
    renderDeckStack();
    renderDiscardStack();
    renderTrumpCard();
    $("rule-summary").textContent = ruleSummary();
    renderOpponents();
    renderTable();
    renderHand();
    renderStatus();
    const logElement = $("event-log");
    setMarkup(logElement, state.log.map(item => `<li>${item}</li>`).join(""));
  }

  $("setup-form").addEventListener("submit", event => { event.preventDefault(); startGame(); });
  function backToSetup() {
    cancelActivity();
    state.phase = "setup";
    state.paused = false;
    $("result-modal").hidden = true;
    $("game-screen").hidden = true;
    $("game-screen").inert = false;
    $("setup-screen").hidden = false;
    $("deck-size").focus();
  }
  $("new-game").addEventListener("click", () => {
    const wasPaused = state.paused;
    setPaused(true);
    if (state.phase === "finished" || window.confirm("Завершить текущую партию и вернуться к настройкам?")) backToSetup();
    else setPaused(wasPaused);
  });
  $("play-again").addEventListener("click", startGame);
  $("back-to-setup").addEventListener("click", backToSetup);
  $("pause-button").addEventListener("click", () => setPaused(!state.paused));
  $("bot-pace").addEventListener("change", () => {
    if (!state.busy && state.pending) { clearTimeout(state.botTimer); state.pending = null; continueGame(); }
  });
  document.addEventListener("visibilitychange", () => setPaused(state.paused));
  window.addEventListener("resize", () => { for (const flight of [...state.flights, ...state.motions]) flight.finish(); });
  document.addEventListener("keydown", event => {
    if (event.key === "Tab") state.keyboardInput = true;
    if (!$("result-modal").hidden && event.key === "Tab") {
      event.preventDefault();
      (document.activeElement === $("play-again") ? $("back-to-setup") : $("play-again")).focus();
    }
  });
  document.addEventListener("pointerdown", () => { state.keyboardInput = false; });
  function describeDifficulty() {
    const level = Number($("bot-level").value), focus = Math.round((level - 1) / 9 * 100);
    $("ai-description").textContent = `Приоритет атак против вас: ${focus}%. Чем выше сложность, тем чаще боты давят на человека и берегут карты друг против друга. Скрытые карты им не видны. Темп ходов выбирается отдельно в партии.`;
  }
  $("bot-level").addEventListener("change", describeDifficulty);
  $("bot-level").setAttribute("aria-describedby", "ai-description");
  $("pass-button").addEventListener("click", () => pass(humanIndex()));
  $("take-button").addEventListener("click", () => takeTable(humanIndex()));
  $("transfer-button").addEventListener("click", () => {
    const card = state.players[humanIndex()].hand.find(item => item.id === state.selectedCardId);
    if (card) transfer(humanIndex(), card);
  });
  restoreStats();
  describeDifficulty();
})();
