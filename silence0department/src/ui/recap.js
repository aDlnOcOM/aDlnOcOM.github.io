/** Короткое возвращение в контекст дела после перерыва. */
import { investigationRecap } from '../domain/investigation-progress.js';
import { escapeHtml } from '../core/utils.js';

export function renderRecap(data, state) {
  if (state.outcome || (!state.field.log.length && !Object.values(state.askedQuestions).flat().length && !state.solvedPuzzles.length)) return '';
  const recap = investigationRecap(data, state);
  return `<section class="case-recap" aria-label="Сводка расследования"><span class="eyebrow">Кира · коротко о текущем деле</span><h3>Где остановились</h3><p>${escapeHtml(recap.text)}</p>
    ${recap.material ? `<button class="button button-ghost button-small" type="button" data-evidence-id="${recap.material.id}">Последняя находка: ${escapeHtml(recap.material.title)}</button>` : ''}
    ${recap.milestones.length ? `<ul class="case-milestones" aria-label="Полезные шаги">${recap.milestones.map(item => `<li>✓ ${item.title}</li>`).join('')}</ul>` : ''}</section>`;
}
