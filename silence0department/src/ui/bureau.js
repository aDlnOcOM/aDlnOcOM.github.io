/** Приёмная: свободный выбор дела, сохранённая полка и история работы бюро. */
import { escapeHtml } from '../core/utils.js';
import { DISTINCTIONS, buildCaseOffers, bureauSummary, caseIdentity, earnedDistinctions } from '../domain/bureau.js';

const dateLabel = value => new Date(value).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' });

// Поручение показывает только публичную фабулу; ни ответ, ни требуемая улика не подсвечиваются.
function offerCard(data, index, bureau) {
  const newKind = !bureau.history.some(item => item.outcome === 'solved' && item.profile === data.profile.id);
  return `<article class="bureau-offer">
    <div class="bureau-card-top"><span class="eyebrow">${escapeHtml(data.profile.label)}</span><span class="tag">${data.profile.timed ? 'На время' : 'В своём темпе'}</span></div>
    <h3>${escapeHtml(data.title)}</h3><p>${escapeHtml(data.story.hook)}</p>
    <dl><div><dt>Сфера</dt><dd>${escapeHtml(data.setting.label)}</dd></div><div><dt>Место</dt><dd>${escapeHtml(data.scene.name)}</dd></div></dl>
    <div class="bureau-offer-foot"><small>${newKind ? 'Новая для вашей практики категория' : 'Новая история знакомой категории'}</small><button type="button" class="button button-primary" data-offer-index="${index}">Принять дело <span aria-hidden="true">↗</span></button></div>
  </article>`;
}

function renderOffers(_app) {
  const bureau = _app.bureau;
  _app.bureauOffers = buildCaseOffers(bureau, _app.caseData);
  const difficultyLabel = { observer: 'Наблюдатель', detective: 'Детектив', inspector: 'Инспектор' }[bureau.difficulty];
  return `<div class="bureau-selection"><div><h3>Какую историю возьмём?</h3><p>Разные направления с учётом вашей практики.</p></div>
    <details class="bureau-preference-details" id="bureau-preferences" ${_app.bureauPreferencesOpen ? 'open' : ''}><summary>${difficultyLabel} · ${bureau.includeTimed ? 'возможна охота' : 'без таймера'} <span aria-hidden="true">⌄</span></summary>
    <div class="bureau-preferences"><label for="bureau-difficulty">Сложность<select id="bureau-difficulty">${[['observer', 'Наблюдатель'], ['detective', 'Детектив'], ['inspector', 'Инспектор']].map(([id, label]) => `<option value="${id}" ${bureau.difficulty === id ? 'selected' : ''}>${label}</option>`).join('')}</select></label>
    <label class="bureau-timed-choice"><input type="checkbox" id="bureau-timed" ${bureau.includeTimed ? 'checked' : ''}>Включить охоту на время</label></div></details>
    <button type="button" class="button button-ghost" data-bureau-refresh>Ещё варианты</button></div>
    ${!bureau.history.some(item => item.outcome === 'solved') ? '<div class="bureau-welcome"><div><b>Впервые в бюро?</b><p>Первое дело с пошаговой помощью.</p></div><button class="button button-ghost" type="button" data-bureau-tutorial>Обучение</button></div>' : ''}
    ${bureau.includeTimed ? '<p class="bureau-risk">В охоте наёмника отсчёт идёт и после закрытия страницы, и на полке дел. На карточке такого поручения будет отметка «На время».</p>' : ''}
    <div class="bureau-offers">${_app.bureauOffers.map((data, index) => offerCard(data, index, bureau)).join('')}</div>
    <p class="fine-print">${_app.caseData && !_app.state.outcome ? 'Текущее расследование автоматически перейдёт на полку со всеми находками и черновиками.' : 'Законченные истории сохраняются в практике бюро. Вернуться к ним можно в разделе «История».'}</p>`;
}

// Полка явно показывает реальную ставку срочного дела и требует второй клик перед удалением снимка.
function renderShelf(_app) {
  const active = _app.caseData ? caseIdentity(_app.caseData) : null;
  const entries = _app.bureau.suspended.filter(item => item.key !== active);
  if (!entries.length) return '<div class="bureau-empty"><span class="eyebrow">Полка свободна</span><h3>Можно менять направление</h3><p>Когда примете другое поручение, текущее незавершённое дело останется здесь. Материалы, беседы и черновик версии сохранятся.</p></div>';
  return `<div class="bureau-shelf">${entries.map(item => `<article class="bureau-history-card">
    <div><span class="eyebrow">${escapeHtml(item.label)} · отложено ${dateLabel(item.savedAt)}</span><h3>${escapeHtml(item.title)}</h3><p>Материалов с выездов: ${item.state.field.found.length} · аналитика: ${item.state.solvedPuzzles.length}. ${item.timed ? 'Реальный срок охоты продолжает идти.' : 'Продолжите в удобное время.'}</p></div>
    <div class="view-actions"><button class="button button-primary" type="button" data-resume-case="${escapeHtml(item.key)}">Продолжить</button>
    ${_app.pendingForgetKey === item.key ? `<button class="button button-ghost" type="button" data-forget-confirm="${escapeHtml(item.key)}">Убрать окончательно</button><button class="button button-ghost" type="button" data-forget-cancel>Оставить</button>` : `<button class="button button-ghost" type="button" data-forget-case="${escapeHtml(item.key)}">Убрать с полки</button>`}</div>
    ${_app.pendingForgetKey === item.key ? '<p class="bureau-risk">Прогресс этого отложенного дела будет удалён. Личный блокнот и текущая игра сохранятся.</p>' : ''}
  </article>`).join('')}</div>`;
}

// История отражает последствия и способы работы; повтор одного кода не увеличивает счётчик дел.
function renderHistory(_app) {
  const earned = earnedDistinctions(_app.bureau);
  const history = _app.bureau.history;
  return `<div class="section-heading"><h3>Почерк вашего бюро</h3><span>${earned.size} из ${DISTINCTIONS.length} знаков мастерства</span></div>
    <div class="bureau-distinctions">${DISTINCTIONS.map(item => `<article class="bureau-distinction ${earned.has(item.id) ? 'is-earned' : ''}"><span aria-hidden="true">${earned.has(item.id) ? '✓' : '○'}</span><div><b>${item.title}</b><p>${item.description}</p><small>${earned.has(item.id) ? 'Есть в вашей практике' : 'Можно освоить в следующих историях'}</small></div></article>`).join('')}</div>
    <div class="section-heading"><h3>Завершённые истории</h3><span>${history.length}</span></div>
    ${history.length ? `<div class="bureau-history">${history.map(item => `<article class="bureau-history-card"><span class="eyebrow">${dateLabel(item.at)} · ${escapeHtml(item.label)}</span><h3>${escapeHtml(item.title)}</h3><span class="tag">${item.outcome === 'solved' ? 'Дело доказано' : 'Охота окончена'}</span><p>${escapeHtml(item.reflection)}</p><small>Полевых материалов: ${item.findings} · аналитика: ${item.analysis} · собеседников: ${item.people}</small><details><summary>Код для повторного расследования</summary><p class="bureau-case-code">${escapeHtml(item.seed)} · ${escapeHtml(item.difficultyKey)} · ${escapeHtml(item.caseKind)}</p><button class="button button-ghost button-small" type="button" data-replay-case="${escapeHtml(item.key)}">Начать повторно</button><p class="fine-print">Новая попытка начинается с нуля. Тот же код учитывается в практике один раз.</p></details></article>`).join('')}</div>` : '<div class="bureau-empty"><h3>Здесь останутся ваши истории</h3><p>Итоги дел, работа с источниками и новые направления будут сохраняться между расследованиями.</p></div>'}`;
}

export function renderBureau(_app) {
  const summary = bureauSummary(_app.bureau);
  document.querySelector('#bureau-subtitle').textContent = summary.title + '. Продолжите начатое или выберите новую историю.';
  document.querySelector('#bureau-stats').innerHTML = `<div><strong>${summary.solved}</strong><span>дел доказано</span></div><div><strong>${summary.variety}/10</strong><span>категорий в практике</span></div><div><strong>${summary.sources}</strong><span>источников защищено</span></div>`;
  for (const tab of document.querySelectorAll('[data-bureau-tab]')) {
    const active = tab.dataset.bureauTab === _app.bureauTab;
    tab.setAttribute('aria-selected', String(active));
    tab.tabIndex = active ? 0 : -1;
  }
  const panel = document.querySelector('#bureau-panel');
  panel.setAttribute('aria-labelledby', 'bureau-tab-' + _app.bureauTab);
  panel.innerHTML = _app.bureauTab === 'shelf' ? renderShelf(_app) : _app.bureauTab === 'history' ? renderHistory(_app) : renderOffers(_app);
  document.querySelector('#bureau-shelf-count').textContent = String(_app.bureau.suspended.filter(item => item.key !== (_app.caseData ? caseIdentity(_app.caseData) : null)).length);
}

export function openBureau(_app, tab = 'offers') {
  _app.recordBureauOutcome();
  _app.bureauTab = ['offers', 'shelf', 'history'].includes(tab) ? tab : 'offers';
  _app.pendingForgetKey = null;
  renderBureau(_app);
  const dialog = document.querySelector('#bureau-dialog');
  if (!dialog.open) dialog.showModal();
}

// Обработчики закреплены на постоянном диалоге, а не создаются заново при каждой карточке.
export function initBureau(_app) {
  const dialog = document.querySelector('#bureau-dialog');
  dialog.addEventListener('toggle', event => {
    if (event.target.id === 'bureau-preferences') _app.bureauPreferencesOpen = event.target.open;
  }, true);
  document.querySelector('#menu-bureau-button').addEventListener('click', () => {
    document.querySelector('#menu-dialog').close();
    _app.openBureau();
  });
  dialog.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (event.target === dialog || button?.hasAttribute('data-close-bureau')) { dialog.close(); return; }
    if (!button) return;
    event.stopPropagation();
    if (button.dataset.bureauTab) {
      _app.bureauTab = button.dataset.bureauTab;
      _app.renderBureau();
      document.querySelector('#bureau-tab-' + _app.bureauTab).focus();
    } else if (button.hasAttribute('data-bureau-refresh')) {
      if (_app.writeBureau({ ..._app.bureau, offerNonce: _app.bureau.offerNonce + 1 })) _app.renderBureau();
      document.querySelector('[data-bureau-refresh]').focus();
    } else if (button.hasAttribute('data-offer-index')) {
      const data = _app.bureauOffers[Number(button.dataset.offerIndex)];
      if (data && _app.startNewCase(data.seed, data.difficultyKey, data.requestedKind)) dialog.close();
    } else if (button.hasAttribute('data-bureau-custom')) {
      dialog.close();
      _app.openNewCaseDialog();
    } else if (button.hasAttribute('data-bureau-tutorial')) {
      if (_app.startNewCase('ПЕРВОЕ-ДЕЛО', 'tutorial', 'death')) dialog.close();
    } else if (button.dataset.resumeCase || button.dataset.replayCase) {
      const key = button.dataset.resumeCase || button.dataset.replayCase;
      const item = [..._app.bureau.suspended, ..._app.bureau.history].find(entry => entry.key === key);
      if (item && _app.startNewCase(item.seed, item.difficultyKey, item.caseKind)) dialog.close();
    } else if (button.dataset.forgetCase) {
      _app.pendingForgetKey = button.dataset.forgetCase;
      _app.renderBureau();
      document.querySelector('[data-forget-confirm]')?.focus();
    } else if (button.hasAttribute('data-forget-cancel')) {
      _app.pendingForgetKey = null;
      _app.renderBureau();
    } else if (button.dataset.forgetConfirm) {
      if (_app.writeBureau({ ..._app.bureau, suspended: _app.bureau.suspended.filter(item => item.key !== button.dataset.forgetConfirm) })) {
        _app.pendingForgetKey = null;
        _app.renderBureau();
      }
    }
  });
  dialog.addEventListener('change', event => {
    if (!['bureau-difficulty', 'bureau-timed'].includes(event.target.id)) return;
    const focus = event.target.id;
    const next = { ..._app.bureau, difficulty: document.querySelector('#bureau-difficulty').value, includeTimed: document.querySelector('#bureau-timed').checked };
    if (_app.writeBureau(next)) _app.renderBureau();
    document.getElementById(focus)?.focus();
  });
  dialog.addEventListener('keydown', event => {
    if (!event.target.matches('[data-bureau-tab]') || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
    event.preventDefault();
    const tabs = [...dialog.querySelectorAll('[data-bureau-tab]')];
    const index = tabs.indexOf(event.target);
    const next = event.key === 'Home' ? 0 : event.key === 'End' ? tabs.length - 1 : (index + (event.key === 'ArrowLeft' ? -1 : 1) + tabs.length) % tabs.length;
    tabs[next].click();
  });
}
