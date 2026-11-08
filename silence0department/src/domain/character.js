/** Манера и напряжение собеседника выводятся из авторского профиля и реально состоявшихся реплик. */
import { CHARACTER_VOICES, DEFAULT_CHARACTER_TYPES } from '../data/character-voices.js';

export function characterVoice(person) {
  return CHARACTER_VOICES[person.mbti] || CHARACTER_VOICES[DEFAULT_CHARACTER_TYPES[person.voiceId || person.personalityId] || 'ISTP'];
}

// Чтение протокола не меняет настроение. Перезагрузка не стирает нажим, блеф и принятые просьбы.
export function conversationAffect(person, state) {
  let strain = 0;
  let dismissed = false;
  const refusals = {};
  for (const line of state.transcripts[person.id] || []) {
    if (line.speaker !== person.name) continue;
    if (line.kind === 'deferred') refusals[line.topic] = (refusals[line.topic] || 0) + 1;
    if (line.emotion === 'heard') { strain -= 2; if (line.topic === 'need-response') dismissed = false; }
    else if (line.emotion === 'dismissed') { strain += 2; dismissed = true; }
    else if (line.action === 'bluff') strain += 2;
    else if (line.action === 'repair') { strain -= 2; dismissed = false; }
    else if (line.approach === 'pressure') strain += 2;
    else if (line.approach === 'provocative') strain += 1;
    else if (['calm', 'precise'].includes(line.approach)) strain -= 1;
    strain = Math.max(0, Math.min(6, strain));
  }
  return { strain, guarded: strain >= characterVoice(person).guardAt, dismissed, refusals };
}

// Первое «нет», повторный отказ и остаточное раздражение звучат по-разному, не раскрывая секрет.
export function personalRefusal(person, affect, topic, harsh) {
  if (affect.refusals[topic]) return harsh ? 'Я уже прошу остановиться. Не заставляйте меня повторять это ещё раз.'
    : 'Я понимаю, что вы теперь спрашиваете спокойнее. Мне всё равно нужно немного прийти в себя.';
  if (!harsh) return 'Вы сейчас говорите спокойнее. Но мне всё ещё трудно отвечать после того, как мы начали.';
  return characterVoice(person).refusal;
}

// Извинение — начало восстановления, а не мгновенное согласие рассказывать все секреты.
export function repairSpeech(person, state) {
  if (conversationAffect(person, state).strain >= 4) return 'Хорошо. Но я не могу просто забыть, как вы со мной говорили. Давайте понемногу.';
  return characterVoice(person).repair;
}
