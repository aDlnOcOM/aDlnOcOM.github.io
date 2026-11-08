/** Состояние активного расследования, сохранение и восстановление снимков с полки. */
import { STORAGE, VIEW_ORDER, DIFFICULTIES } from '../data/catalog.js';
import detective from '../domain/engine.js';
import { generateCase } from '../domain/generator.js';
import { investigationMilestones } from '../domain/investigation-progress.js';

// Обрабатывает отдельный шаг этого раздела через общий контекст приложения.
export function createInitialState(_app, data) {

  const firstEvidence = data.difficultyKey === "tutorial" ? [] : ["ev-scene", "ev-victim", "ev-access", "ev-witness"];
  const boardIds = [...data.suspects.map((person) => person.id), ...firstEvidence];
  const boardPositions = {};
  boardIds.forEach((id, index) => {
    const column = index % 4;
    const row = Math.floor(index / 4);
    boardPositions[id] = { x: 35 + column * 190, y: 38 + row * 185 };
  });
  const timelinePuzzle = data.puzzles.find((puzzle) => puzzle.kind === "timeline");
  return {
    ...detective.initialState(data),
    view: "overview",
    startedAt: Date.now(),
    solvedPuzzles: [],
    hintsUsed: [],
    importantIds: [],
    readEvidenceIds: [],
    boardIds,
    boardPositions,
    boardLinks: [],
    boardSelected: [],
    boardNotes: [],
    transcripts: {},
    askedQuestions: {},
    conversationMemory: {},
    comparisonDrafts: {},
    comparisons: [],
    activeSuspect: data.suspects[0].id,
    tasks: {},
    timelineOrder: timelinePuzzle ? [...timelinePuzzle.initialOrder] : [],
    computer: {
      app: "mail",
      opened: "mail-1",
      finds: [],
      query: "",
      searchResults: [],
      toolOutput: "",
    },
    toolRuns: {},
    report: null,
    celebratedMilestones: [],
    tutorial: data.difficultyKey === "tutorial" ? { step: 0, hidden: false, completed: false } : null,
    lastSavedAt: Date.now(),
  };
}


// Возвращает текущие данные без изменения хода расследования.
export function getEvidence(_app, id) {
  const { caseData } = _app;
  return caseData?.evidence.find((item) => item.id === id) || null;
}


// Возвращает текущие данные без изменения хода расследования.
export function getSuspect(_app, id) {
  const { caseData } = _app;
  return caseData?.suspects.find((person) => person.id === id) || null;
}


// Обрабатывает отдельный шаг этого раздела через общий контекст приложения.
export function isEvidenceUnlocked(_app, item) {
  const { state } = _app;
  if (!item.lockedBy) return true;
  if (item.lockedBy.startsWith("field-")) return state.field.found.includes(item.lockedBy);
  if (item.lockedBy.startsWith("task-")) return state.tasks[item.lockedBy]?.status === "done";
  if (item.lockedBy.startsWith("computer-")) return state.computer.finds.includes(item.lockedBy);
  return state.solvedPuzzles.includes(item.lockedBy);
}


// Обрабатывает отдельный шаг этого раздела через общий контекст приложения.
export function availableEvidence(_app) {
  const { caseData } = _app;
  const { isEvidenceUnlocked } = _app;
  return caseData ? caseData.evidence.filter(isEvidenceUnlocked) : [];
}


// Сохраняет код генерации и прогресс; абсолютный срок не сбрасывается.
export function saveCase(_app) {
  const { caseData, state } = _app;
  if (!caseData || !state) return;
  const reached = investigationMilestones(state);
  const unseen = reached.filter(item => !(state.celebratedMilestones || []).includes(item.id));
  state.celebratedMilestones = reached.map(item => item.id);
  state.lastSavedAt = Date.now();
  try {
    localStorage.setItem(
      STORAGE.activeCase,
      JSON.stringify({ seed: caseData.seed, difficultyKey: caseData.difficultyKey, caseKind: caseData.requestedKind, state }),
    );
    if (_app.recordBureauOutcome()) _app.storageWarning = false;
    if (unseen.length && _app.experienceReady && !state.outcome) {
      const milestone = unseen.at(-1);
      _app.toast(milestone.title + '. ' + milestone.text);
    }
    return true;
  } catch {
    _app.storageFailure();
    return false;
  }
}

// Общая гидратация для старта страницы и возврата с полки: сроки и черновики не пересоздаются.
export function restoreCaseState(_app, data, saved) {
  const initial = _app.createInitialState(data);
  const restored = { ...initial, ...JSON.parse(JSON.stringify(saved)) };
  restored.field = { ...initial.field, ...saved.field };
  restored.computer = { ...initial.computer, ...saved.computer };
  restored.decisions = { ...initial.decisions, ...saved.decisions, leads: { ...saved.decisions?.leads } };
  restored.boardLinks = (restored.boardLinks || []).map(_app.boardLink).filter(link => link.from && link.to);
  restored.boardNotes ||= [];
  if (!VIEW_ORDER.includes(restored.view)) restored.view = 'overview';
  if (!Array.isArray(saved.celebratedMilestones)) restored.celebratedMilestones = investigationMilestones(restored).map(item => item.id);
  detective.checkThreat(data, restored);
  return restored;
}


// Восстанавливает именно сохранённый профиль и проверяет истечение срока до первого действия.
export function loadCase(_app) {
  let { caseData, state } = _app;
  const { updateCompletedTasks } = _app;
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE.activeCase));
    if (!saved?.seed || !DIFFICULTIES[saved.difficultyKey] || !saved.state) return false;
    _app.caseData = caseData = generateCase(saved.seed, saved.difficultyKey, saved.caseKind || "auto");
    _app.state = state = _app.restoreCaseState(caseData, saved.state);
    if (saved.difficultyKey === "tutorial") state.tutorial ||= { step: 0, hidden: false, completed: false };
    updateCompletedTasks(false);
    return true;
  } catch {
    return false;
  }
}
