// Переключение страниц внутри одного HTML-файла.
const pages = document.querySelectorAll('.page');
const video = document.getElementById('nature-video');
const audio = document.getElementById('nature-audio');
const videoButton = document.getElementById('video-toggle');
const motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');

function showPage() {
  const hash = location.hash.slice(1);
  const pageId = ['exam', 'lab', 'relax'].includes(hash) ? hash : 'portfolio';
  pages.forEach(page => { page.hidden = page.id !== pageId; });
  document.querySelectorAll('nav a').forEach(link => {
    if (link.getAttribute('href') === '#' + (hash === 'catalog' ? 'catalog' : pageId)) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });
  document.body.classList.toggle('relax-active', pageId === 'relax');
  document.title = (pageId === 'portfolio' ? 'Shev B V — портфолио' : document.querySelector('#' + pageId + ' h1').textContent) + ' — aDlnOcOM';
  if (pageId !== 'relax') { video.pause(); audio.pause(); }
  if (pageId !== 'lab') stopMotion();
  if (['about', 'catalog', 'community'].includes(hash)) document.getElementById(hash).scrollIntoView();
  else if (hash === 'main') document.getElementById('main').focus();
  else window.scrollTo(0, 0);
}
window.addEventListener('hashchange', showPage);

// HTML5 проверяет required, pattern и типы полей до события submit.
const examForm = document.getElementById('exam-form');
const review = document.getElementById('review');
const result = document.getElementById('exam-result');
const formError = document.getElementById('form-error');
const day = document.getElementById('day');
const month = document.getElementById('month');

function updateDays() {
  const previous = day.value;
  const maximum = month.value ? new Date(2028, Number(month.value), 0).getDate() : 31;
  day.replaceChildren(new Option('День', ''));
  for (let number = 1; number <= maximum; number++) day.add(new Option(number, number));
  if (Number(previous) <= maximum) day.value = previous;
}
updateDays();
month.addEventListener('change', updateDays);

examForm.addEventListener('invalid', () => {
  examForm.classList.add('attempted');
  formError.textContent = 'Заполните все обязательные поля.';
}, true);

examForm.addEventListener('input', () => {
  review.hidden = true;
  result.hidden = true;
  formError.textContent = '';
});

examForm.addEventListener('submit', event => {
  event.preventDefault();
  const data = new FormData(examForm);
  const rows = [
    ['ФИО', data.get('student')], ['Курс', data.get('course')],
    ['Факультет', data.get('faculty')], ['Номер группы', data.get('group')],
    ['Предмет', data.get('subject')], ['Преподаватель', data.get('teacher')],
    ['Дата и время', data.get('day') + ' ' + ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'][Number(month.value) - 1] + ', ' + data.get('time')],
    ['Форма сдачи', data.get('mode')]
  ];
  const body = document.getElementById('review-body');
  body.replaceChildren();
  rows.forEach(([label, value]) => {
    const row = document.createElement('tr');
    const heading = document.createElement('th');
    const cell = document.createElement('td');
    heading.scope = 'row';
    heading.textContent = label;
    cell.textContent = String(value).trim();
    row.append(heading, cell);
    body.append(row);
  });
  formError.textContent = '';
  result.hidden = true;
  review.hidden = false;
  document.getElementById('confirm-record').disabled = false;
  document.getElementById('review-title').focus();
  review.scrollIntoView({ block: 'start' });
});
document.getElementById('edit-record').addEventListener('click', () => {
  review.hidden = true;
  examForm.elements.student.focus();
});
document.getElementById('confirm-record').addEventListener('click', event => {
  result.textContent = '✓ Запись подтверждена. ' + examForm.elements.student.value.trim() + ', группа ' + examForm.elements.group.value.trim() + '.';
  result.hidden = false;
  event.currentTarget.disabled = true;
  result.scrollIntoView({ block: 'center' });
});

// Записная книжка: используем только собственный ключ localStorage.
const storageKey = 'adlnocom.notes';
const notesField = document.getElementById('notes');
const newNote = document.getElementById('new-note');
const notesStatus = document.getElementById('notes-status');
let notes = [];
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) notes = saved.filter(note => typeof note === 'string');
} catch {
  notesStatus.textContent = 'Не удалось прочитать записи. Хранилище браузера недоступно.';
}
function displayNotes() { notesField.value = notes.join('\n'); }
displayNotes();
document.getElementById('notes-form').addEventListener('submit', event => {
  event.preventDefault();
  const text = newNote.value.trim();
  if (!text) return;
  try {
    const updated = [...notes, text];
    localStorage.setItem(storageKey, JSON.stringify(updated));
    notes = updated;
    displayNotes();
    newNote.value = '';
    notesStatus.textContent = 'Запись сохранена.';
    newNote.focus();
  } catch { notesStatus.textContent = 'Не удалось сохранить запись. Проверьте доступ к хранилищу браузера.'; }
});
document.getElementById('clear-notes').addEventListener('click', () => {
  try {
    localStorage.removeItem(storageKey);
    notes = [];
    displayNotes();
    notesStatus.textContent = 'Все записи удалены.';
  } catch { notesStatus.textContent = 'Не удалось удалить записи.'; }
});

// Перенос мышью и обычной кнопкой (клавиатура / телефон).
function moveItem(item, bin) {
  bin.querySelector('.bin-items').append(item);
  document.getElementById('drag-status').textContent = item.querySelector('span').textContent + ': ' + bin.querySelector('h3').textContent;
}
document.querySelectorAll('.drag-item').forEach(item => {
  item.addEventListener('dragstart', event => {
    event.dataTransfer.setData('text/plain', item.id);
    event.dataTransfer.effectAllowed = 'move';
  });
  item.addEventListener('dragend', () => document.querySelectorAll('.bin').forEach(bin => bin.classList.remove('over')));
  item.querySelector('button').addEventListener('click', event => {
    const otherId = item.closest('.bin').id === 'bin-left' ? 'bin-right' : 'bin-left';
    moveItem(item, document.getElementById(otherId));
    event.currentTarget.focus();
  });
});
document.querySelectorAll('.bin').forEach(bin => {
  bin.addEventListener('dragover', event => { event.preventDefault(); bin.classList.add('over'); });
  bin.addEventListener('dragleave', () => bin.classList.remove('over'));
  bin.addEventListener('drop', event => {
    event.preventDefault();
    bin.classList.remove('over');
    const id = event.dataTransfer.getData('text/plain');
    if (['item-1', 'item-2', 'item-3'].includes(id)) moveItem(document.getElementById(id), bin);
  });
});

// Canvas: три примитива, анимация только по нажатию.
const canvas = document.getElementById('canvas');
const context = canvas.getContext('2d');
const canvasButton = document.getElementById('canvas-toggle');
const fish = document.getElementById('fish');
const fishButton = document.getElementById('fish-toggle');
let animationId = 0;
let moving = false;
let x = 130;
let lastTime = 0;
function draw() {
  context.clearRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = '#d8eea0';
  context.beginPath(); context.arc(x, 120, 44, 0, Math.PI * 2); context.fill();
  context.strokeStyle = '#b9d2c5'; context.lineWidth = 3;
  context.beginPath(); context.moveTo(435, 52); context.lineTo(495, 168); context.lineTo(375, 168); context.closePath(); context.stroke();
  context.beginPath(); context.moveTo(610, 76); context.lineTo(800, 165); context.stroke();
}
function animate(time) {
  if (!moving) return;
  if (lastTime) x += Math.min(time - lastTime, 40) * .12;
  lastTime = time;
  if (x > canvas.width - 44) x = 44;
  draw();
  animationId = requestAnimationFrame(animate);
}
function stopMotion() {
  moving = false;
  cancelAnimationFrame(animationId);
  canvasButton.textContent = 'Запустить анимацию';
  canvasButton.setAttribute('aria-pressed', 'false');
  fish.classList.remove('spinning');
  fishButton.textContent = 'Вращать рыбу';
  fishButton.setAttribute('aria-pressed', 'false');
}
canvasButton.addEventListener('click', () => {
  if (moving) { stopMotion(); return; }
  moving = true; lastTime = 0;
  canvasButton.textContent = 'Остановить анимацию';
  canvasButton.setAttribute('aria-pressed', 'true');
  animationId = requestAnimationFrame(animate);
});
fishButton.addEventListener('click', () => {
  const active = fish.classList.toggle('spinning');
  fishButton.textContent = active ? 'Остановить рыбу' : 'Вращать рыбу';
  fishButton.setAttribute('aria-pressed', String(active));
});
draw();

// Медиа запускаются по выбору пользователя, звук — штатным HTML5-плеером.
function updateVideoButton() {
  videoButton.textContent = video.paused ? 'Включить видео' : 'Приостановить видео';
  videoButton.setAttribute('aria-pressed', String(!video.paused));
}
video.addEventListener('play', updateVideoButton);
video.addEventListener('pause', updateVideoButton);
videoButton.addEventListener('click', async () => {
  if (!video.paused) { video.pause(); return; }
  try { await video.play(); }
  catch { document.getElementById('media-status').textContent = 'Не удалось включить видео. Проверьте файл assets/nature.mp4.'; }
});
document.getElementById('reduce-motion').addEventListener('click', () => { video.pause(); stopMotion(); });
motionPreference.addEventListener('change', event => { if (event.matches) { video.pause(); stopMotion(); } });
document.addEventListener('visibilitychange', () => { if (document.hidden) { video.pause(); stopMotion(); } });
showPage();
