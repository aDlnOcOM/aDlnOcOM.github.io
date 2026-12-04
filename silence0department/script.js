import { advance, clueBy, evaluateReport, freshSeed, listFiles, notesKey, openFile, readCurrent, readProgress, saveFile } from './src/investigation.js';
import { cabinet, esc, page, views } from './src/desk-views.js';
import { icon } from './src/desk-art.js';

const main = document.querySelector('#workspace');
const modal = document.querySelector('#dialog');
const modalBody = document.querySelector('#modal-body');
const modalMsg = document.querySelector('#modal-message');
const announce = document.querySelector('#announce');
const saveStatus = document.querySelector('#save-state');
const cache = new Map();
const memoryStore = {
  get length() { return cache.size; }, key: i => [...cache.keys()][i],
  getItem: k => cache.get(k) ?? null, setItem: (k,v) => cache.set(k,String(v)),
};
let store;
try { store = window.localStorage; void store.length; } catch { store = memoryStore; }
let file, ui, toastTimer;
function remember() {
  try {
    saveFile(store,file.data,file.state);
    saveStatus.textContent = store === memoryStore ? 'Сохранено до закрытия вкладки' : 'Прогресс сохранён';
  } catch {
    saveStatus.textContent = 'Сохранение недоступно';
    // Keep the active run usable when the browser denies storage or its quota is exhausted.
    saveFile(memoryStore,file.data,file.state);
  }
}
function knownFiles() {
  const rows = new Map();
  for (const db of [store,memoryStore]) {
    try {
      for (const f of listFiles(db)) {
        const key=f.seed+'/'+f.difficulty;
        if (!rows.has(key) || rows.get(key).updated<f.updated) rows.set(key,f);
      }
    } catch { /* browser storage unavailable */ }
  }
  return [...rows.values()].sort((a,b)=>b.updated-a.updated);
}
function start(seed,difficulty) {
  file = openFile(store,seed,difficulty);
  const pending = readProgress(memoryStore,file.data);
  if (pending.moves.length>file.state.moves.length) file.state=pending;
  ui = { view:'desk', room:'scene', who:null, reportDraft:{}, linkDraft:{} };
  remember();
  render();
}
function render() {
  main.innerHTML = page(file.data,file.state,ui);
  document.title = views[ui.view]+' · '+file.data.title+' · Тихий отдел';
  const deskLink = document.querySelector('.top-link[data-action="go:desk"]');
  if (ui.view==='desk') deskLink.setAttribute('aria-current','page');
  else deskLink.removeAttribute('aria-current');
}
function tell(text) {
  clearTimeout(toastTimer);
  announce.textContent = text;
  toastTimer = setTimeout(()=>{ announce.textContent=''; },5500);
}
function go(view) {
  if (!Object.hasOwn(views,view) || (view==='outcome'&&!file.state.outcome)) return;
  ui.view=view;
  if(view==='interviews') ui.who=null;
  render();
  document.querySelector('#case-title')?.focus();
  window.scrollTo(0,0);
}
function follow(action) {
  Array.from(main.querySelectorAll('[data-action]')).find(el=>el.dataset.action===action)?.focus({preventScroll:true});
}
async function commit(move,message) {
  const active=file;
  const write=()=>{
    if (file!==active) return false;
    const saved=readProgress(store,file.data);
    if (saved.moves.length>=file.state.moves.length) file.state=saved;
    const accepted=advance(file.data,file.state,move);
    if(accepted) remember();
    render();
    if(accepted && message) tell(message);
    return accepted;
  };
  if (!navigator.locks) return write();
  main.inert = true;
  try {
    return await navigator.locks.request('quiet-department/'+active.data.seed+'/'+active.data.difficulty,write);
  } finally {
    main.inert = false;
  }
}
function showModal(title,content) {
  document.querySelector('#dialog-title').textContent=title;
  modalMsg.textContent='';
  modalBody.innerHTML=content;
  modal.showModal();
}
function readText(key) {
  if(cache.has(key)) return memoryStore.getItem(key);
  try { return store.getItem(key)||''; } catch { return ''; }
}
const quotesKey='quiet-department.quotes.v1', checklistKey='quiet-department.checklist.v1';
function noteItems() {
  try {
    const items=JSON.parse(readText(checklistKey));
    if(Array.isArray(items)) return items.filter(x=>typeof x?.text==='string');
  } catch { /* No saved checklist. */ }
  return [];
}
function writeNote(key,value) {
  memoryStore.setItem(key,value);
  try {
    store.setItem(key,value);
    modalMsg.textContent=store===memoryStore?'Запись сохранена до закрытия вкладки.':'Запись сохранена.';
  } catch { modalMsg.textContent='Запись сохранена только до закрытия вкладки.'; }
}
function paintChecklist() {
  document.querySelector('#note-items').innerHTML=noteItems().map((x,i)=>`<div class="note-item"><label class="check"><input type="checkbox" data-check="${i}" ${x.done?'checked':''}>${esc(x.text)}</label><button class="text-btn" type="button" data-action="remove-note:${i}" aria-label="Убрать из списка: ${esc(x.text)}">Убрать</button></div>`).join('');
}
function notebook() {
  const extra='<details class="register"><summary>Цитаты и список вопросов</summary><label class="control"><span>Цитаты</span><textarea rows="4" id="quotes"></textarea></label><h3>Вопросы к проверке</h3><div id="note-items"></div><form class="form-stack" id="note-item-form"><label class="control"><span>Новый вопрос</span><input name="question" required></label><button class="btn">Добавить вопрос</button></form></details>';
  showModal('Личный блокнот','<label class="control"><span>Ваши записи</span><textarea id="notes" rows="10" placeholder="Имена, зацепки, вопросы к следующей беседе…"></textarea></label><p class="sub">Один блокнот для всех дел. Записи доступны в этом браузере.</p>'+extra);
  const area=document.querySelector('#notes');
  area.value=readText(notesKey);
  document.querySelector('#quotes').value=readText(quotesKey);
  paintChecklist();
  area.focus();
}

document.addEventListener('click',async event=>{
  const target=event.target.closest('[data-action]');
  if(!target) return;
  const [action,arg,extra]=target.dataset.action.split(':');
  const {data}=file;
  if(action==='go') return go(arg);
  if(action==='depart' && await commit({type:'depart',channel:arg},'Первый материал приобщён к делу.')) {
    return go(arg==='witness'?'interviews':arg);
  }
  if(action==='close') return modal.close();
  if(action==='notes') return notebook();
  if(action==='remove-note'){
    const items=noteItems(), removed=items.splice(Number(arg),1)[0];
    if(!removed) return;
    ui.removedNote={item:removed,index:Number(arg)};
    writeNote(checklistKey,JSON.stringify(items)); paintChecklist();
    modalMsg.innerHTML+=' <button class="text-btn" type="button" data-action="undo-note">Вернуть вопрос</button>';
    modalMsg.querySelector('button').focus(); return;
  }
  if(action==='undo-note'&&ui.removedNote) {
    const items=noteItems(); items.splice(ui.removedNote.index,0,ui.removedNote.item);
    ui.removedNote=null; writeNote(checklistKey,JSON.stringify(items)); paintChecklist();
    document.querySelector('[name="question"]').focus(); return;
  }
  if(action==='cabinet') return showModal('Картотека',cabinet(knownFiles(),data));
  if(action==='load') { modal.close(); start(Number(arg),extra); return go('desk'); }
  if(action==='room') { ui.room=arg; render(); return follow('room:'+arg); }
  if(action==='person') {
    if(data.edition===2 && !file.state.first) await commit({type:'depart',channel:'witness'});
    ui.who=arg; ui.view='interviews'; render(); document.querySelector('#case-title').focus(); return;
  }
  if(action==='meet'&&await commit({type:'meet',person:ui.who,mode:arg},'Беседа начата.')) return follow('ask:alibi');
  if(action==='ask'&&await commit({type:'ask',person:ui.who,topic:arg},'Ответ внесён в протокол.')) {
    return focusResult('.reply',el=>el.querySelector('small')?.textContent===target.textContent.trim());
  }
  if(action==='find'&&await commit({type:'open',id:arg},'Материал добавлен в папку следователя.')) {
    return focusResult('.document',el=>el.querySelector('h3')?.textContent===clueBy(data,arg).title);
  }
  if(action==='decide'&&await commit({type:'decide',choice:Number(arg)},'Решение передано дежурному.')) return focusResult('.dispatch',()=>true);
});
function focusResult(selector,matches) {
  const node=[...main.querySelectorAll(selector)].find(matches);
  if(node) { node.tabIndex=-1; node.focus(); }
}

document.addEventListener('input',event=>{
  if(event.target.id==='notes' || event.target.id==='quotes') writeNote(event.target.id==='notes'?notesKey:quotesKey,event.target.value);
  if(event.target.form?.id==='report-form') ui.reportDraft=readReport(event.target.form);
  if(event.target.form?.id==='link-form') ui.linkDraft=Object.fromEntries(new FormData(event.target.form));
});
document.addEventListener('change',event=>{
  if(event.target.matches('[data-check]')){
    const items=noteItems(), item=items[Number(event.target.dataset.check)];
    if(item){ item.done=event.target.checked; writeNote(checklistKey,JSON.stringify(items)); }
    return;
  }
  if(!['compare0','compare1'].includes(event.target.name)) return;
  ui[event.target.name==='compare0'?'compareA':'compareB']=event.target.value;
  render(); main.querySelector('[name="'+event.target.name+'"]').focus();
});
function readReport(form) {
  const values=new FormData(form);
  return {person:values.get('person'),motive:values.get('motive'),method:values.get('method'),methodProof:values.get('methodProof'),proof:values.getAll('proof'),filing:values.get('filing')};
}
document.addEventListener('submit',async event=>{
  event.preventDefault();
  const form=event.target, formData=new FormData(form);
  if (form.id==='exhibit-form') {
    const id=formData.get('exhibit');
    if (await commit({type:'present',person:ui.who,id},'Ответ записан в протокол.')) {
      focusResult('.reply',el=>el.querySelector('small')?.textContent===clueBy(file.data,id).title);
    }
    return;
  }
  if(form.id==='note-item-form'){
    const text=formData.get('question').trim();
    if(!text) { form.elements.question.focus(); return; }
    const items=noteItems();
    items.push({id:crypto.getRandomValues(new Uint32Array(2)).join('-'),text,done:false});
    writeNote(checklistKey,JSON.stringify(items)); paintChecklist(); form.reset(); form.elements.question.focus(); return;
  }
  if(form.id==='new-file') {
    const value=formData.get('seed').trim(), level=formData.get('difficulty');
    try { start(value===''?freshSeed(knownFiles()):value,level); modal.close(); go('desk'); }
    catch(error) { modalMsg.textContent=error.message; form.elements.seed.focus(); }
  }
  if(form.id==='link-form') {
    if(!await commit({type:'link',...Object.fromEntries(formData)},'Связь записана.')) return tell('Выберите две разные улики и новую пометку.');
    ui.linkDraft={}; render(); main.querySelector('[name="a"]').focus();
  }
  if(form.id==='report-form') {
    const report=readReport(form);
    const problem=evaluateReport(file.data,file.state,report);
    if(problem) { let feedback=form.querySelector('.form-feedback'); if(!feedback){ feedback=document.createElement('p'); feedback.className='notice form-feedback'; feedback.setAttribute('role','alert'); form.append(feedback); } feedback.textContent=problem; feedback.tabIndex=-1; feedback.focus(); return; }
    if(await commit({type:'report',...report})) go('outcome');
  }
});
document.querySelectorAll('[data-icon]').forEach(el=>{ el.innerHTML=icon(el.dataset.icon,el.classList.contains('seal')?29:18); });
const ref=readCurrent(store);
start(...(ref??[freshSeed(knownFiles()),'detective']));
