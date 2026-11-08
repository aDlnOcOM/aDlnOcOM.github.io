/** Три глубины помощи по открытому прогрессу. Генераторская истина и ответы задач не читаются. */
import { FIELD_TOOLS, TUTORIAL_STEPS } from '../data/catalog.js';

export const GUIDANCE_LEVELS = [[1, 'Направление'], [2, 'Где искать'], [3, 'Как проверить']];
const DIRECTIONS = {
  'field-trace': 'Начните с наблюдаемого следа и контрольного источника. Внешнее сходство само по себе не устанавливает причину события.',
  'field-identity': 'Первый след уже дал код и адрес. Установите, кто получил предмет: получение ещё не доказывает его использование.',
  'field-corroboration': 'Получатель известен. Теперь нужен независимый источник о том, что происходило у места события в нужное время.',
  'field-motive': 'Механизм и маршрут нужно отделить от личного интереса. Проверьте первичную переписку и копию другой стороны.',
  'field-series': 'В особом деле проверьте, как эпизод связан с другими событиями или расчётами. Похожий внешний почерк не заменяет оригиналы.',
};

export function investigationHint(data, state, requestedLevel = 1) {
  const level = [1, 2, 3].includes(Number(requestedLevel)) ? Number(requestedLevel) : 1;
  if (state.tutorial && !state.tutorial.completed) {
    const step = TUTORIAL_STEPS[state.tutorial.step] || TUTORIAL_STEPS[0];
    const text = level === 1 ? step.title : (step.body || [step.title]).join(' ') + (level === 3 && step.action ? ' ' + step.action + '.' : '');
    return { stage: 'tutorial-' + state.tutorial.step, level, text, view: step.view || 'overview' };
  }
  const found = new Set(state.field.found);
  // Архивный путь остаётся самостоятельным: помощь не требует начинать заново с полевого следа.
  if (!found.size && state.solvedPuzzles.length >= 2) {
    const texts = ['У вас уже есть результаты аналитики. Отделите подтверждённые факты от предположений и найдите недостающее звено.',
      'Разложите открытые заключения на доске связей. Для каждой связи подпишите, какой источник её поддерживает.',
      'Проверьте происхождение следа, личную привязку и независимую временную запись. Мотив требует отдельного источника. После этого формулируйте версию из 3–5 материалов.'];
    return { stage: 'archive-route', level, text: texts[level - 1], view: level === 3 ? 'report' : 'board' };
  }
  const target = ['field-trace', 'field-identity', 'field-corroboration', 'field-motive',
    ...(data.requiredEvidenceIds.includes('field-series') ? ['field-series'] : [])].find(id => !found.has(id));
  if (target) {
    const scene = data.scenes.find(item => item.spots.some(spot => spot.evidenceId === target));
    const spot = scene?.spots.find(item => item.evidenceId === target);
    const text = level === 1 || !spot ? DIRECTIONS[target]
      : level === 2 ? 'В разделе «На месте» откройте «' + scene.name + '» и изучите точку «' + spot.label + '». ' + spot.description
        : 'Точка «' + spot.label + '», место «' + scene.name + '»: используйте «' + FIELD_TOOLS[spot.tool] + '». После проверки прочитайте материал и отметьте, чего этот источник не устанавливает.';
    return { stage: target, level, text, view: 'field' };
  }
  const texts = ['Главные полевые источники собраны. Сопоставьте версии людей с оригиналами и сформулируйте объяснение, которое выдержит независимую проверку.',
    'Откройте «Моя версия». Назовите человека, мотив и механизм, затем подберите независимую цепочку. Документы можно перечитать прямо из формы.',
    'Приложите 3–5 материалов: связь следа с получателем, независимое подтверждение времени и источник личного интереса. Особое дело требует ещё проверки эпизодов или расчётов. Черновик сохранится при чтении документа.'];
  return { stage: 'report', level, text: texts[level - 1], view: level === 1 ? 'interviews' : 'report' };
}
