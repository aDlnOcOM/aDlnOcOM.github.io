'use strict';
(() => {
  const menu = document.querySelector('.profile-menu');
  if (!menu) return;
  const label = menu.querySelector('.profile-label');
  const guest = menu.querySelector('.guest-links');
  const member = menu.querySelector('.member-links');
  function update() {
    let user = null;
    try { user = SiteStore.current(); } catch { /* navigation still works */ }
    label.textContent = user ? user.name : 'Профиль';
    guest.hidden = Boolean(user); member.hidden = !user;
    menu.querySelector('.profile-name').textContent = user ? 'u/' + user.name : '';
  }
  menu.querySelector('.logout').addEventListener('click', () => { try { SiteStore.logout(); menu.open = false; if (document.body.dataset.screen === 'account') location.href = 'login.html'; } catch (error) { alert(error.message); } });
  document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });
  window.addEventListener('storage', update); window.addEventListener('communitychange', update); update();
})();
