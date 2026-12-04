import {username} from './model.js';

export function startLogin(client, notice, fail) {
  const byId = id => document.getElementById(id);
  const form = byId('auth-form');
  const fields = form.elements;
  const params = new URLSearchParams(location.search);
  const next = params.get('next') === 'comments' ? 'comments.html' : 'account.html';
  const mode = params.get('mode') || location.hash.slice(1);
  const signingUp = mode === 'register';
  const resetting = mode === 'reset';
  let session;
  let busy = false;
  byId('already').querySelector('a').href = next;
  for (const link of document.querySelectorAll('#auth-tabs a, #reset-link a')) {
    const url = new URL(link.href);
    if (next === 'comments.html') url.searchParams.set('next', 'comments');
    link.href = url;
  }

  function showField(name, visible) {
    const input = fields.namedItem(name);
    input.closest('label').hidden = !visible;
    input.disabled = !visible;
    input.required = visible;
  }

  function render() {
    const {ready, user, profile} = session;
    const finishing = Boolean(user && !profile);
    byId('auth-loading').hidden = ready;
    byId('already').hidden = !profile;
    byId('auth-tabs').hidden = Boolean(user);
    form.hidden = !ready || Boolean(profile);
    byId('reset-link').hidden = !ready || Boolean(user) || signingUp || resetting;
    byId('auth-title').textContent = profile ? 'Вы вошли как u/' + profile.name
      : finishing ? 'Выберите имя' : signingUp ? 'Регистрация' : resetting ? 'Сброс пароля' : 'Вход';
    for (const [id, selected] of [['login-tab', !signingUp && !resetting], ['register-tab', signingUp]]) {
      byId(id).classList.toggle('secondary', !selected);
      if (selected) byId(id).setAttribute('aria-current', 'page');
      else byId(id).removeAttribute('aria-current');
    }
    showField('email', !finishing);
    showField('username', finishing || signingUp);
    showField('password', !finishing && !resetting);
    showField('confirm', !finishing && signingUp);
    fields.password.minLength = signingUp ? 8 : 1;
    fields.password.autocomplete = signingUp ? 'new-password' : 'current-password';
    byId('auth-submit').textContent = finishing ? 'Сохранить имя' : signingUp ? 'Создать аккаунт' : resetting ? 'Отправить письмо' : 'Войти';
    byId('auth-submit').disabled = busy;
  }
  client.observeIdentity(value => { session = value; render(); }, error => {
    byId('auth-loading').textContent = 'Не удалось загрузить профиль.';
    byId('auth-loading').hidden = false;
    fail(error);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !session?.ready) return;
    busy = true;
    byId('auth-submit').disabled = true;
    notice('');
    try {
      const email = fields.email.value.trim();
      if (session.user) {
        await client.createProfile(fields.username.value);
      } else if (resetting) {
        try { await client.resetPassword(email); }
        catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
        notice('Если аккаунт существует, на почту придёт письмо для сброса пароля.');
        return;
      } else if (signingUp) {
        const name = username(fields.username.value);
        if (fields.password.value !== fields.confirm.value) throw new Error('Пароли не совпадают.');
        await client.register(email, fields.password.value);
        fields.password.value = fields.confirm.value = '';
        await client.createProfile(name);
      } else {
        await client.logIn(email, fields.password.value);
        fields.password.value = '';
        // The account page also offers profile completion after an interrupted registration.
      }
      location.assign(next);
    } catch (error) { fail(error); }
    finally { busy = false; byId('auth-submit').disabled = false; }
  });
}
