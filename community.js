'use strict';
(async () => {
  const $ = id => document.getElementById(id);
  const screen = document.body.dataset.screen;
  const date = value => new Date(value).toLocaleString('ru-RU', {dateStyle:'medium', timeStyle:'short'});
  const showStatus = (text, error = false) => { const el = $('status'); if (el) { el.hidden = false; el.textContent = text; el.classList.toggle('error', error); } };
  try { await SiteStore.initialize(); } catch (error) { if (screen === 'login') { $('auth-error').textContent = error.message; $('auth-submit').disabled = true; } else showStatus(error.message, true); return; }
  if (screen === 'login') {
    const form = $('auth-form'); let busy = false;
    function renderAuth() {
      const register = location.hash === '#register';
      const user = SiteStore.current();
      form.hidden = Boolean(user); $('already').hidden = !user;
      $('auth-title').textContent = register ? 'Регистрация' : 'Вход';
      $('auth-submit').textContent = register ? 'Создать аккаунт' : 'Войти';
      $('confirm-label').hidden = !register; form.elements.confirm.required = register;
      form.elements.password.minLength = register ? 8 : 1;
      form.elements.password.autocomplete = register ? 'new-password' : 'current-password';
      for (const [tab, active] of [[$('login-tab'), !register], [$('register-tab'), register]]) { tab.classList.toggle('secondary', !active); if (active) tab.setAttribute('aria-current','page'); else tab.removeAttribute('aria-current'); }
    }
    window.addEventListener('hashchange', () => { $('auth-error').textContent = ''; renderAuth(); });
    window.addEventListener('storage', renderAuth); window.addEventListener('communitychange', renderAuth); renderAuth();
    form.addEventListener('submit', async event => {
      event.preventDefault(); if (busy) return;
      busy = true; $('auth-submit').disabled = true; $('auth-error').textContent = '';
      try {
        const {username, password, confirm} = form.elements;
        if (location.hash === '#register') { if (password.value !== confirm.value) throw new Error('Пароли не совпадают.'); await SiteStore.register(username.value, password.value); }
        else await SiteStore.login(username.value, password.value);
        location.href = new URLSearchParams(location.search).get('next') === 'comments' ? 'comments.html' : 'account.html';
      } catch (error) { $('auth-error').textContent = error.message; }
      finally { busy = false; $('auth-submit').disabled = false; }
    });
    return;
  }
  let tab = 'own'; let editing = null;
  const createElement = (tag, text, cls) => { const el = document.createElement(tag); if (text !== undefined) el.textContent = text; if (cls) el.className = cls; return el; };
  const button = (text, handler, cls = 'secondary compact') => { const el = createElement('button', text, cls); el.type = 'button'; el.addEventListener('click', handler); return el; };
  async function action(fn, message) { try { await fn(); if (message) showStatus(message); } catch (error) { showStatus(error.message, true); } }
  function card(c, user, pinned) {
    const article = createElement('article', undefined, 'card comment-card');
    const meta = createElement('div', undefined, 'comment-meta');
    meta.append(createElement('span', c.author.slice(0,1).toUpperCase(), 'mini-avatar'), createElement('strong', 'u/' + c.author), createElement('time', date(c.createdAt), 'muted'));
    meta.querySelector('time').dateTime = c.createdAt;
    if (c.updatedAt) meta.append(createElement('span','изменено','muted'));
    article.append(meta);
    const own = user && c.authorId === user.id;
    if (own && editing?.id === c.id) {
      const form = createElement('form'); const field = createElement('textarea'); field.value = editing.body; field.required = true; field.maxLength = 3000; field.rows = 4; field.setAttribute('aria-label','Редактировать комментарий');
      field.addEventListener('input', () => { if (editing?.id === c.id) editing.body = field.value; });
      const save = createElement('button','Сохранить','compact'); save.type = 'submit';
      const controls = createElement('div',undefined,'comment-actions'); controls.append(save,button('Отмена',()=>{editing=null;render();}));
      form.append(field,controls); article.append(form);
      form.addEventListener('submit', event => { event.preventDefault(); const body = field.value; action(async()=>{ await SiteStore.edit(c.id,body,user.id); editing=null; render(); },'Комментарий изменён.'); });
    } else article.append(createElement('p', c.body, 'comment-body'));
    const controls = createElement('div',undefined,'comment-actions');
    if (user) { const pin = button(pinned?'★ Открепить':'☆ Закрепить',()=>action(()=>SiteStore.pin(c.id,user.id))); pin.setAttribute('aria-pressed',String(pinned)); controls.append(pin); }
    if (own) { controls.append(button('Изменить',()=>{editing={id:c.id,body:c.body};render(); const field = $('feed').querySelector('textarea'); if(field) field.focus();}),button('Удалить',()=>{if(window.confirm('Удалить этот комментарий без возможности отмены?')) action(()=>SiteStore.remove(c.id,user.id),'Комментарий удалён.');},'secondary compact danger')); }
    if (controls.childNodes.length) article.append(controls); return article;
  }
  function render() {
    try {
      const data = SiteStore.read(); const user = SiteStore.current(data); const pins = new Set(user ? data.pins[user.id] || [] : []);
      const mine = user ? data.comments.filter(c=>c.authorId===user.id) : [];
      let list = [...data.comments];
      if (screen === 'account') {
        $('account-guest').hidden=Boolean(user); $('account-content').hidden=!user;
        if (!user) { $('feed').replaceChildren(); editing=null; return; }
        $('avatar').textContent=user.name[0].toUpperCase(); $('account-name').textContent='u/'+user.name; $('joined').textContent='Дата регистрации: '+date(user.createdAt); $('own-count').textContent=mine.length; $('pin-count').textContent=pins.size;
        list = tab==='own'?mine:list.filter(c=>pins.has(c.id));
        for (const [el, active] of [[$('own-tab'),tab==='own'],[$('pins-tab'),tab==='pins']]) { el.setAttribute('aria-pressed',String(active)); el.classList.toggle('secondary',!active); }
      } else {
        $('guest-prompt').hidden=Boolean(user); $('comment-form').hidden=!user; $('import-label').hidden=!user;
        const query=$('search').value.trim().toLowerCase(); list=list.filter(c=>!query || (c.author+' '+c.body).toLowerCase().includes(query));
      }
      if (editing && (!user || !data.comments.some(c=>c.id===editing.id && c.authorId===user.id))) editing=null;
      const direction=screen==='comments' && $('sort').value==='old'?1:-1;
      list.sort((a,b)=>direction*(Date.parse(a.createdAt)-Date.parse(b.createdAt)) || a.id.localeCompare(b.id));
      $('count').textContent=`Комментариев: ${list.length}`;
      $('feed').replaceChildren(...(list.length?list.map(c=>card(c,user,pins.has(c.id))):[createElement('div',screen==='account'?'Здесь пока ничего нет.':'Комментарии не найдены.','card muted')]));
    } catch (error) { showStatus(error.message,true); }
  }
  if (screen === 'comments') {
    $('search').addEventListener('input',render); $('sort').addEventListener('change',render);
    $('comment-form').addEventListener('submit', event=>{event.preventDefault(); const form=event.currentTarget; const user=SiteStore.current(); if(!user)return; const submit=form.querySelector('button'); submit.disabled=true; action(async()=>{await SiteStore.create(form.elements.body.value,user.id); form.reset();},'Комментарий опубликован.').finally(()=>{submit.disabled=false;});});
    $('export').addEventListener('click',()=>{try {const blob=new Blob([JSON.stringify(SiteStore.read().comments,null,2)+'\n'],{type:'application/json'});const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download='comments.json';document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);}catch(error){showStatus(error.message,true);}});
    $('import').addEventListener('change',async event=>{const input=event.currentTarget;const file=input.files[0];if(!file)return; const user=SiteStore.current(); if(!user)return; try {if(file.size>5*1024*1024)throw new Error('Максимальный размер JSON — 5 МБ.');const result=await SiteStore.importComments(JSON.parse(await file.text()),user.id);$('json-status').textContent=`Добавлено: ${result.added}. Пропущено: ${result.skipped}.`;}catch(error){$('json-status').textContent='Ошибка: '+error.message;}finally{input.value='';}});
  } else { $('own-tab').addEventListener('click',()=>{tab='own';render();});$('pins-tab').addEventListener('click',()=>{tab='pins';render();}); }
  window.addEventListener('communitychange',render);window.addEventListener('storage',render);render();
})();
