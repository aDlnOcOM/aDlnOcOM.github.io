import {authErrors, errorMessage} from './model.js';
import {remainingDelay, recordFailure, clearFailures} from './login-throttle.js';

const byId = id => document.getElementById(id);
const modes = {
  login: {title: 'Вход', action: 'Войти', pending: 'Входим…', fields: ['email', 'password']},
  register: {title: 'Регистрация', action: 'Создать аккаунт', pending: 'Создаём аккаунт…', fields: ['email', 'username', 'password', 'confirm']},
  reset: {title: 'Сброс пароля', action: 'Отправить письмо', pending: 'Отправляем письмо…', fields: ['email']},
  profile: {title: 'Выберите имя', action: 'Сохранить имя', pending: 'Сохраняем имя…', fields: ['username']},
};
const errorFields = {
  'auth/email-already-in-use': 'email', 'auth/invalid-email': 'email',
  'auth/weak-password': 'password', 'auth/password-does-not-meet-requirements': 'password',
  'community/name-taken': 'username',
};

export function startLogin(client, notice, fail) {
  // The SDK retries the provider challenge on sign-in if preloading is unavailable.
  client.warmAuthProtection().catch(() => {});
  const form = byId('auth-form');
  const fields = form.elements;
  const params = new URLSearchParams(location.search);
  const next = params.get('next') === 'comments' ? 'comments.html' : 'account.html';
  const requested = params.get('mode') || location.hash.slice(1);
  const page = ['register', 'reset'].includes(requested) ? requested : 'login';
  const reveal = byId('show-password');
  const submit = byId('auth-submit');
  const inputs = [...form.querySelectorAll('input[name]')];
  let session = {};
  let mode = page;
  let busy = false;
  let cooldownTimer;
  let signedInUid = null;
  const continueLink = byId('already').querySelector('a');
  continueLink.href = next;
  if (next === 'comments.html') {
    continueLink.target = '_blank';
    continueLink.rel = 'noopener noreferrer';
  }
  for (const link of document.querySelectorAll('#auth-tabs a, #reset-link a')) {
    const url = new URL(link.href);
    if (next === 'comments.html') url.searchParams.set('next', 'comments');
    link.href = url;
  }

  function fieldError(input, message = '') {
    byId(input.name + '-error').textContent = message;
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }

  function values() {
    return Object.fromEntries(inputs.map(input => [input.name, input.value]));
  }

  function render() {
    if (busy) return;
    const {ready, user, profile} = session;
    if (ready && user && signedInUid === user.uid) {
      signedInUid = null;
      if (profile) { location.assign(next); return; }
    }
    const waiting = !ready || Boolean(signedInUid);
    const previousMode = mode;
    mode = user && !profile ? 'profile' : page;
    const screen = modes[mode];
    byId('auth-loading').hidden = !waiting;
    byId('already').hidden = !profile;
    byId('auth-tabs').hidden = Boolean(user);
    form.hidden = waiting || Boolean(profile);
    byId('reset-link').hidden = form.hidden || mode !== 'login';
    byId('auth-title').textContent = profile ? 'Вы вошли как u/' + profile.name : screen.title;
    for (const id of ['login', 'register']) {
      const link = byId(id + '-tab');
      if (id === mode) link.setAttribute('aria-current', 'page');
      else link.removeAttribute('aria-current');
    }
    for (const input of inputs) {
      const visible = screen.fields.includes(input.name);
      input.closest('.auth-field').hidden = !visible;
      input.required = visible;
      input.disabled = !visible;
      input.readOnly = false;
      if (!visible || previousMode !== mode) fieldError(input);
    }
    byId('password-hint').hidden = mode !== 'register';
    fields.email.autocomplete = mode === 'login' ? 'username' : 'email';
    fields.password.autocomplete = mode === 'register' ? 'new-password' : 'current-password';
    reveal.closest('label').hidden = !screen.fields.includes('password');
    if (mode !== previousMode) {
      reveal.checked = false;
      fields.password.type = fields.confirm.type = 'password';
      if (mode === 'profile') fields.password.value = fields.confirm.value = '';
    }
    clearTimeout(cooldownTimer);
    const delay = mode === 'profile' ? 0 : remainingDelay();
    submit.disabled = delay > 0;
    submit.textContent = delay > 0 ? 'Повторить через ' + Math.ceil(delay / 1000) + ' с' : screen.action;
    if (delay > 0) cooldownTimer = setTimeout(render, Math.min(delay, 1000));
    form.removeAttribute('aria-busy');
    if (previousMode !== mode && mode === 'profile' && !form.hidden) fields.username.focus();
  }

  reveal.addEventListener('change', () => {
    fields.password.type = fields.confirm.type = reveal.checked ? 'text' : 'password';
  });
  window.addEventListener('storage', render);
  form.addEventListener('focusout', event => {
    const input = event.target;
    if (!busy && input.name && !input.disabled && input.value && !input.hasAttribute('aria-invalid')) {
      fieldError(input, authErrors(mode, values())[input.name]);
    }
  });
  form.addEventListener('input', event => {
    const input = event.target;
    if (!input.name || busy) return;
    const errors = authErrors(mode, values());
    if (input.hasAttribute('aria-invalid')) fieldError(input, errors[input.name]);
    if (input === fields.password && fields.confirm.hasAttribute('aria-invalid')) fieldError(fields.confirm, errors.confirm);
    notice('');
  });

  client.observeIdentity(value => { session = value; render(); }, error => {
    byId('auth-loading').textContent = 'Не удалось загрузить профиль.';
    byId('auth-loading').hidden = false;
    fail(error);
  });

  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (busy || !session.ready || form.hidden || (mode !== 'profile' && remainingDelay())) return;
    notice('');
    const data = values();
    const errors = authErrors(mode, data);
    for (const input of inputs) fieldError(input, errors[input.name]);
    const invalid = inputs.find(input => errors[input.name]);
    if (invalid) { invalid.focus(); return; }

    busy = true;
    form.setAttribute('aria-busy', 'true');
    for (const input of inputs) input.readOnly = true;
    submit.disabled = true;
    submit.textContent = modes[mode].pending;
    const email = data.email.trim();
    let failure;
    try {
      if (mode === 'reset') {
        try { await client.resetPassword(email); }
        catch (error) { if (error.code !== 'auth/user-not-found') throw error; }
        notice('Если аккаунт существует, на почту придёт письмо для сброса пароля.');
      } else if (mode === 'login') {
        const {user} = await client.logIn(email, data.password);
        clearFailures();
        fields.password.value = '';
        signedInUid = user.uid;
      } else {
        if (mode === 'register') {
          await client.register(email, data.password);
          fields.password.value = fields.confirm.value = '';
        }
        await client.createProfile(data.username);
        location.assign(next);
      }
    } catch (error) { recordFailure(error.code); failure = error; }
    finally { busy = false; render(); }
    if (failure) {
      const input = fields.namedItem(errorFields[failure.code] || '');
      if (input && !input.disabled && !form.hidden) {
        fieldError(input, failure.code === 'community/name-taken' ? failure.message : errorMessage(failure));
        input.focus();
      } else fail(failure);
    }
  });
}
