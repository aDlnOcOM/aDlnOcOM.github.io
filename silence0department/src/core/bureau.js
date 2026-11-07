/** Сохранение карьеры и безопасное переключение между расследованиями. */
import { STORAGE } from '../data/catalog.js';
import { generateCase } from '../domain/generator.js';
import { BUREAU_STORAGE, SHELF_LIMIT, caseIdentity, outcomeRecord, parseBureau, rememberOutcome, snapshotCase } from '../domain/bureau.js';

// Ошибка квоты не прерывает игру и не выдаётся за успешное сохранение.
export function storageFailure(_app) {
  if (!_app.storageWarning && _app.experienceReady) {
    _app.toast('Браузер не смог сохранить данные. Не закрывайте страницу: освободите место для данных сайта и повторите действие.', true);
  }
  _app.storageWarning = true;
  _app.setStatus('Не удалось сохранить прогресс в браузере');
}

export function loadBureau(_app) {
  try { return parseBureau(localStorage.getItem(BUREAU_STORAGE)); }
  catch { return parseBureau(null); }
}

export function writeBureau(_app, next) {
  try {
    localStorage.setItem(BUREAU_STORAGE, JSON.stringify(next));
    _app.bureau = next;
    return true;
  } catch {
    storageFailure(_app);
    return false;
  }
}

// Завершение фиксируется при первом сохранении исхода, включая восстановление просроченной охоты.
export function recordBureauOutcome(_app) {
  if (!_app.caseData || !_app.state?.outcome) return true;
  const record = outcomeRecord(_app.caseData, _app.state);
  const next = rememberOutcome(_app.bureau, record);
  return next !== _app.bureau ? writeBureau(_app, next) : true;
}

// Сначала сохраняем обе истории, затем меняем активную. При сбое любой записи старый прогресс остаётся.
export function activateInvestigation(_app, seed, difficultyKey, caseKind) {
  if (!_app.recordBureauOutcome()) return false;
  const data = generateCase(seed.toUpperCase(), difficultyKey, caseKind);
  const key = caseIdentity(data);
  if (_app.caseData && !_app.state.outcome && caseIdentity(_app.caseData) === key) {
    _app.toast('Это дело уже на вашем столе. Его прогресс сохранён.');
    return false;
  }
  const existing = _app.bureau.suspended.find(item => item.key === key);
  const nextState = existing ? _app.restoreCaseState(data, existing.state) : _app.createInitialState(data);
  let next = { ..._app.bureau, suspended: [..._app.bureau.suspended] };
  if (_app.caseData && !_app.state.outcome) {
    const current = snapshotCase(_app.caseData, _app.state);
    next.suspended = [current, ...next.suspended.filter(item => item.key !== current.key)];
    if (next.suspended.filter(item => item.key !== key).length > SHELF_LIMIT) {
      _app.toast('На полке уже восемь дел. Продолжите одно из них или уберите ненужное из приёмной.', true);
      return false;
    }
  }
  if (!writeBureau(_app, next)) return false;
  try {
    nextState.lastSavedAt = Date.now();
    localStorage.setItem(STORAGE.activeCase, JSON.stringify({
      seed: data.seed, difficultyKey, caseKind, state: nextState,
    }));
  } catch {
    storageFailure(_app);
    return false;
  }
  _app.caseData = data;
  _app.state = nextState;
  _app.lastCaseSwitchResumed = Boolean(existing);
  // После записи активного дела дубль можно убрать с полки; сбой очистки не теряет снимок.
  next = { ...next, suspended: next.suspended.filter(item => item.key !== key) };
  if (writeBureau(_app, next)) _app.storageWarning = false;
  return true;
}
