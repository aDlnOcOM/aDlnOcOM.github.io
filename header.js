'use strict';
(() => {
  const menu = document.querySelector('.profile-menu');
  if (!menu) return;
  const status = menu.querySelector('.profile-status');
  if (status) {
    const failed = () => { status.textContent = 'Не удалось загрузить профиль.'; };
    import('./community/client.js').then(client => {
      client.observeIdentity(({user, profile}) => {
        status.textContent = '';
        menu.querySelector('.guest-links').hidden = Boolean(user);
        menu.querySelector('.member-links').hidden = !user;
        menu.querySelector('.profile-label').textContent = profile?.name || 'Профиль';
        menu.querySelector('.profile-name').textContent = profile ? 'u/' + profile.name : 'Мой профиль';
      }, failed);
      menu.querySelector('.logout').addEventListener('click', async () => {
        try {
          await client.logOut();
          menu.open = false;
        } catch { status.textContent = 'Не удалось выйти. Повторите попытку.'; }
      });
    }).catch(failed);
  }
  document.addEventListener('click', event => { if (!menu.contains(event.target)) menu.open = false; });
  document.addEventListener('keydown', event => { if (event.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); } });

  const top = document.createElement('button');
  top.type = 'button';
  top.className = 'back-to-top';
  top.textContent = '↑';
  top.title = 'Наверх';
  top.setAttribute('aria-label', 'Наверх');
  top.hidden = true;
  document.body.append(top);

  function updateTop() {
    const page = document.scrollingElement;
    const distance = page.scrollHeight - page.clientHeight;
    top.hidden = distance <= 0 || page.scrollTop < distance * 0.2;
  }

  top.addEventListener('click', () => {
    menu.closest('header').querySelector('.logo').focus({preventScroll: true});
    window.scrollTo({top: 0});
  });
  window.addEventListener('scroll', updateTop, {passive: true});
  window.addEventListener('resize', updateTop);
  new ResizeObserver(updateTop).observe(document.body);
  updateTop();
})();
