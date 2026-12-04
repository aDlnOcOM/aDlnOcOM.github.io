import {errorMessage} from './community/model.js';

const status = document.getElementById('status');
function notice(message, error = false) {
  status.hidden = !message;
  status.textContent = message;
  status.classList.toggle('error', error);
}
function fail(error) { notice(errorMessage(error), true); }

try {
  const client = await import('./community/client.js');
  if (document.body.dataset.screen === 'login') {
    const {startLogin} = await import('./community/login.js');
    startLogin(client, notice, fail);
  } else {
    const {startFeed} = await import('./community/feed.js');
    startFeed(client, notice, fail);
  }
} catch (error) {
  const loader = document.querySelector('#auth-loading, #account-info, #count');
  if (loader) loader.textContent = 'Сообщество недоступно.';
  fail(error);
}
