/** Сводка и заметные шаги строятся только из действий и уже полученных материалов. */
export function investigationMilestones(state) {
  const found = state.field.found;
  const people = Object.values(state.askedQuestions).filter(questions => questions.length).length;
  return [
    { id: 'source', title: 'Первый проверяемый след', text: 'У наблюдения появился контрольный источник.', reached: found.includes('field-trace') },
    { id: 'voices', title: 'История с двух сторон', text: 'Вы выслушали двух участников. Теперь можно сравнить их рассказы.', reached: people >= 2 },
    { id: 'analysis', title: 'Проверка дала результат', text: 'Аналитическое заключение добавлено в материалы.', reached: state.solvedPuzzles.length > 0 },
    { id: 'testimony', title: 'Показания сопоставлены', text: 'Первая цитата и уточнение сохранены рядом с источником.', reached: (state.comparisons || []).some(item => item.status === 'clarified') },
    { id: 'independent', title: 'Независимый источник найден', text: 'Есть отдельная запись для сопоставления с первым рассказом.', reached: found.includes('field-corroboration') },
    { id: 'fairness', title: 'Ложная линия проверена', text: 'Анонимное обвинение исключено контрольным источником.', reached: state.decisions.leads.anonymous === 'excluded' },
  ].filter(item => item.reached);
}

// Короткая сводка помогает вернуться после перерыва, не раскрывая ещё не открытые сведения.
export function investigationRecap(data, state) {
  const last = state.field.log.at(-1);
  const comparison = state.comparisons?.at(-1);
  const fromConversation = comparison && (!last || comparison.at > last.at);
  const material = fromConversation ? data.evidence.find(item => item.id === comparison.evidenceId) : [...state.field.found].reverse().map(id => data.evidence.find(item => item.id === id)).find(Boolean);
  const people = Object.keys(state.askedQuestions).filter(id => state.askedQuestions[id].length);
  return {
    text: fromConversation ? comparison.explanation : last?.text || (people.length ? 'Разговоры сохранены дословно. Сопоставьте услышанное с материалами и временными отметками.' : 'Начните с одного вопроса: какой независимый источник мог бы проверить исходную версию?'),
    material,
    people: people.length,
    milestones: investigationMilestones(state),
  };
}
