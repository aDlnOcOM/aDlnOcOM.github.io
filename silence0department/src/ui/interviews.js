/** Комната бесед: отображение и запись действий; факты и речь принадлежат домену. */
import { escapeHtml, initials } from '../core/utils.js';
import detective from '../domain/engine.js';
import { toneReaction } from '../domain/conversations.js';
import { conversationAffect } from '../domain/character.js';
import { acknowledgedSources, buildInterviewQuestions, conversationOpening, documentSpeech, ensureConversationStarted, rememberAcknowledgements } from '../domain/dialogue.js';
import { conversationControlsMarkup, renderComparisonPanel, setupComparisonPanel } from './conversations.js';

// Совместимый доступ к личным темам; условия и ответы определяются в одном месте.
export function livingQuestions(_app, person) {
  return buildInterviewQuestions(_app.caseData, _app.state, person).filter(question => !['where', 'relation', 'detail', 'method', 'timeline'].includes(question.id));
}

export function interviewQuestions(_app, person) {
  return buildInterviewQuestions(_app.caseData, _app.state, person);
}

export function renderConversationControls(_app, person) {
  return conversationControlsMarkup(_app, person);
}

// Предъявление и сопоставление используют одну речь; признания записываются отдельно от просмотра.
export function presentEvidence(_app, id) {
  const { caseData, state } = _app;
  const { getEvidence, getSuspect, isEvidenceUnlocked, saveCase, toast, renderCurrentView } = _app;
  if (state.outcome || detective.checkThreat(caseData, state)) { renderCurrentView(); return; }
  const item = getEvidence(id);
  const person = getSuspect(state.activeSuspect);
  if (!item || !isEvidenceUnlocked(item) || !person) return;
  state.presented[person.id] ||= [];
  const known = acknowledgedSources(state, person.id);
  if (known.has(id) || (state.transcripts[person.id] || []).some(line => line.action === 'present' && line.evidenceId === id)) {
    toast('Ответ по этому материалу уже записан.'); return;
  }
  detective.spend(caseData, state, 10);
  if (state.outcome) { saveCase(); renderCurrentView(); return; }
  const reply = documentSpeech(person, item, { known, affect: conversationAffect(person, state), hadAlibi: (state.askedQuestions[person.id] || []).includes('where') });
  if (!state.presented[person.id].includes(id)) state.presented[person.id].push(id);
  rememberAcknowledgements(state, person.id, reply.acknowledges);
  ensureConversationStarted(state, person).push(
    { speaker: 'Детектив', text: `Посмотрите на материал: ${item.code} · ${item.title}. Что вы об этом скажете?` },
    { speaker: person.name, kind: 'clarification', action: 'present', text: reply.text, evidenceId: item.id },
  );
  saveCase();
  renderCurrentView();
}

// Формирует представление из актуального состояния; данные пользователя экранируются.
export function renderInterviews(_app) {
  const { dom, caseData, state } = _app;
  const { getSuspect, renderConversationControls, interviewQuestions } = _app;
  const active = getSuspect(state.activeSuspect) || caseData.suspects[0];
  const transcript = state.transcripts[active.id] || [];
  const questions = interviewQuestions(active);
  const asked = state.askedQuestions[active.id] || [];
  dom.workspace.innerHTML = `
    <div class="view">
      <header class="view-header">
        <div><span class="eyebrow">Комната бесед</span><h2>Беседы</h2><p>Собеседники сообщают только то, что помнят или готовы сообщить. Сопоставляйте слова с независимыми фактами.</p></div>
      </header>
      <div class="interview-layout">
        <div class="suspect-list">
          ${caseData.suspects.map((person) => `<button class="suspect-button${person.id === active.id ? " is-active" : ""}" type="button" data-suspect-id="${person.id}">
            <i class="person-avatar">${initials(person.name)}</i><span><strong>${escapeHtml(person.name)}</strong><small>${escapeHtml(person.role)}</small></span>${(state.askedQuestions[person.id] || []).length ? '<span class="interview-seen">✓</span>' : ""}
          </button>`).join("")}
        </div>
        <section class="interview-room">
          <details class="interview-profile"><summary>Наблюдения о манере общения · ${escapeHtml(active.mbti || "—")}</summary><p>${escapeHtml(active.personality)}. ${escapeHtml(active.behavior)}. Манера общения помогает выбрать тон; виновность устанавливается по источникам.</p></details>
          <div class="interview-subject"><i class="person-avatar">${initials(active.name)}</i><div><h3>${escapeHtml(active.name)}</h3><p>${escapeHtml(active.role)} · ${escapeHtml(active.employer)}</p></div></div>
          ${renderConversationControls(active)}
          <div class="transcript" id="transcript">
            ${transcript.length ? transcript.map((line) => `<div class="dialogue-line${line.speaker === "Детектив" ? " is-detective" : ""}${line.kind === "observation" ? " is-observation" : ""}"><b>${escapeHtml(line.speaker)}</b><p>${line.kind === "observation" ? `<em>${escapeHtml(line.text)}</em>` : escapeHtml(line.text)}</p></div>`).join("") : `<div class="dialogue-line"><b>${escapeHtml(active.name)}</b><p>${escapeHtml(conversationOpening(active))}</p></div>`}
          </div>
          ${renderComparisonPanel(_app, active, questions)}
          <div class="question-panel">${transcript.at(-1)?.kind === 'deferred' ? '<p class="fine-print" role="status">К этой теме можно вернуться. Обсудите другой вопрос, учтите просьбу собеседника или восстановите контакт.</p>' : ''}<span>Выберите реплику. Тон влияет на ход разговора.</span><div class="question-grid">
            ${questions.filter(item => !item.locked && !asked.includes(item.id)).map(item => `<button type="button" class="question-button" data-question-id="${item.id}" ${state.outcome ? 'disabled' : ''}>${escapeHtml(item.utterance)}</button>`).join("") || '<p class="fine-print">Доступные темы обсуждены. Новые материалы откроют дополнительные вопросы.</p>'}
          </div><details class="locked-questions"><summary>Другие темы · ${questions.filter(item => item.locked || asked.includes(item.id)).length}</summary><div class="question-grid">
            ${questions.filter(item => item.locked || asked.includes(item.id)).map(item => `<button type="button" class="question-button ${asked.includes(item.id) ? "is-asked" : "is-locked"}" data-question-id="${item.id}" disabled>${escapeHtml(item.utterance)}<small class="question-lock">${asked.includes(item.id) ? "Обсудили · ответ сохранён в разговоре" : escapeHtml(item.lockReason || "Сначала проверьте источник")}</small></button>`).join("")}
          </div></details></div>
        </section>
      </div>
    </div>
  `;
  const transcriptElement = document.querySelector("#transcript");
  if (transcriptElement) transcriptElement.scrollTop = transcriptElement.scrollHeight;
  setupComparisonPanel(_app, active, questions);
}


// Отказ остаётся в разговоре, но тему можно вернуть после смены тона или восстановления контакта.
export function askQuestion(_app, questionId) {
  const { caseData, state } = _app;
  const { getSuspect, saveCase, interviewQuestions, renderInterviews, renderCurrentView } = _app;
  if (state.outcome || detective.checkThreat(caseData, state)) { renderCurrentView(); return; }
  const person = getSuspect(state.activeSuspect);
  if (!person) return;
  const question = interviewQuestions(person).find(item => item.id === questionId);
  if (!question || question.locked || (state.askedQuestions[person.id] || []).includes(questionId)) return;
  const approach = state.approach;
  const reaction = toneReaction(person, approach);
  const rapportDelta = question.rapportDelta ?? reaction.delta;
  detective.spend(caseData, state, reaction.seconds, reaction.noise);
  if (state.outcome) { saveCase(); renderCurrentView(); return; }
  const previousTrust = state.rapport[person.id] || 0;
  state.rapport[person.id] = Math.max(-3, Math.min(3, previousTrust + rapportDelta));
  state.askedQuestions[person.id] ||= [];
  if (!question.deferred) state.askedQuestions[person.id].push(questionId);
  if (question.sourceId) {
    state.presented[person.id] ||= [];
    if (!state.presented[person.id].includes(question.sourceId)) state.presented[person.id].push(question.sourceId);
  }
  rememberAcknowledgements(state, person.id, question.acknowledges);
  const transcript = ensureConversationStarted(state, person);
  transcript.push({ speaker: 'Детектив', text: question.utterance, topic: question.id });
  if (question.deferred || (rapportDelta > 0 && previousTrust <= 0) || (rapportDelta < 0 && previousTrust >= 0)) {
    transcript.push({ speaker: 'Наблюдение', text: reaction.observation, kind: 'observation' });
  }
  transcript.push({ speaker: person.name, text: question.answer, kind: question.deferred ? 'deferred' : question.kind || 'answer',
    topic: question.id, emotion: question.emotion, approach, at: Date.now() });
  saveCase();
  renderInterviews();
  _app.updateChrome();
}
