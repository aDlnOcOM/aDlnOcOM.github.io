'use strict';
(() => {
  const owner = 'aDlnOcOM';
  const percent = new Intl.NumberFormat('ru', {style: 'percent', maximumFractionDigits: 2});
  const smallPercent = new Intl.NumberFormat('ru', {style: 'percent', maximumSignificantDigits: 2});
  const tags = new Set('A BLOCKQUOTE BR CODE DD DIV DL DT EM H1 H2 H3 H4 H5 H6 HR IMG KBD LI OL P PRE S STRONG TABLE TBODY TD TH THEAD TR UL'.split(' '));
  const ignored = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'FORM', 'TEMPLATE', 'SVG']);
  const displayName = value => value.replace(/\bShev[\s._-]+B(?:[\s._-]+V)?\b/giu, owner);

  function safeUrl(input, base) {
    if (!input) return null;
    try {
      const url = new URL(input, base);
      return url.protocol === 'https:' ? url.href : null;
    } catch {
      return null;
    }
  }

  function readmeFragment(html, repo) {
    const input = document.createElement('template');
    input.innerHTML = html;
    const fragment = document.createDocumentFragment();
    const fileBase = 'https://github.com/' + owner + '/' + repo + '/blob/HEAD/';
    const imageBase = 'https://raw.githubusercontent.com/' + owner + '/' + repo + '/HEAD/';

    function appendChildren(source, target) {
      for (const child of source.childNodes) {
        if (child.nodeType === Node.TEXT_NODE) {
          target.append(document.createTextNode(displayName(child.textContent)));
          continue;
        }
        if (child.nodeType !== Node.ELEMENT_NODE || ignored.has(child.tagName)) continue;
        if (!tags.has(child.tagName)) {
          appendChildren(child, target);
          continue;
        }
        const element = document.createElement(child.tagName.toLowerCase());
        if (child.tagName === 'A') {
          const href = safeUrl(child.getAttribute('href'), fileBase);
          if (href) {
            element.href = href;
            element.target = '_blank';
            element.rel = 'noopener noreferrer';
          }
        }
        if (child.tagName === 'IMG') {
          const src = safeUrl(child.getAttribute('src'), imageBase);
          if (!src) continue;
          element.src = src;
          element.alt = displayName(child.getAttribute('alt') || '');
          element.loading = 'lazy';
          element.referrerPolicy = 'no-referrer';
        }
        appendChildren(child, element);
        target.append(element);
      }
    }
    appendChildren(input.content, fragment);
    return fragment;
  }

  function formatShare(share) {
    if (share < 0.001) return smallPercent.format(share);
    const label = percent.format(share);
    return share < 1 && label === percent.format(1) ? '> ' + percent.format(0.9999) : label;
  }

  function languageLabel(name, share) {
    const row = document.createElement('div');
    row.className = 'repo-language-label';
    const label = document.createElement('span');
    label.textContent = name;
    const value = document.createElement('strong');
    value.textContent = formatShare(share);
    row.append(label, value);
    return row;
  }

  function showLanguages(target, data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid language statistics');
    const languages = Object.entries(data).filter(([, bytes]) => Number.isFinite(bytes) && bytes > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!languages.length) {
      target.textContent = 'GitHub пока не определил языки.';
      return;
    }
    const top = languages.slice(0, 3);
    const total = languages.reduce((sum, [, bytes]) => sum + bytes, 0);
    if (languages.length > 3) top.push(['Другие', languages.slice(3).reduce((sum, [, bytes]) => sum + bytes, 0)]);

    const fragment = document.createDocumentFragment();
    const useBars = top.length > 2;
    const [leader, leaderBytes] = top[0];
    let axisMax = 1;
    if (useBars && leaderBytes / total >= 0.9) {
      fragment.append(languageLabel(leader, leaderBytes / total));
      const heading = document.createElement('h4');
      heading.className = 'repo-language-subtitle';
      heading.textContent = 'Остальные языки · ' + formatShare((total - leaderBytes) / total);
      fragment.append(heading);
      top.shift();
      // Use a round upper tick on the enlarged scale. All labels still use the repository total.
      const largest = Math.max(...top.map(([, bytes]) => bytes)) / total;
      const unit = 10 ** Math.floor(Math.log10(largest));
      axisMax = [1, 2, 5, 10].map(step => step * unit).find(tick => tick >= largest) ?? 10 * unit;
    }
    const list = document.createElement('ul');
    list.className = 'repo-language-list';
    for (const [name, bytes] of top) {
      const share = bytes / total;
      const item = document.createElement('li');
      item.append(languageLabel(name, share));
      if (useBars) {
        const track = document.createElement('div');
        track.className = 'repo-language-track';
        track.setAttribute('aria-hidden', 'true');
        const bar = document.createElement('span');
        bar.style.width = (share / axisMax * 100) + '%';
        track.append(bar);
        item.append(track);
      }
      list.append(item);
    }
    fragment.append(list);
    if (useBars) {
      const axis = document.createElement('div');
      axis.className = 'repo-language-axis';
      for (const text of [percent.format(0), 'Доля от всего кода', formatShare(axisMax)]) {
        const label = document.createElement('span');
        label.textContent = text;
        axis.append(label);
      }
      fragment.append(axis);
    }
    target.replaceChildren(fragment);
  }

  const dialog = document.getElementById('repo-dialog');
  const content = dialog.querySelector('.repo-dialog-content');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let opener = null;
  let motion = null;

  function animateCard(closing) {
    if (reducedMotion.matches || !dialog.animate || !opener?.isConnected) return null;
    const from = opener.closest('[data-repository]').getBoundingClientRect();
    const to = dialog.getBoundingClientRect();
    const dx = from.left - to.left + (from.width - to.width) / 2;
    const dy = from.top - to.top + (from.height - to.height) / 2;
    const small = {transform: `translate(${dx}px, ${dy}px) scale(${from.width / to.width}, ${from.height / to.height})`, opacity: 0.45};
    const full = {transform: 'none', opacity: 1};
    return dialog.animate(closing ? [full, small] : [small, full], {
      duration: closing ? 140 : 180, easing: closing ? 'ease-in' : 'ease-out',
    });
  }

  function dismiss() {
    if (!dialog.open || dialog.classList.contains('is-closing')) return;
    dialog.classList.add('is-closing');
    if (motion?.playState === 'running' && !reducedMotion.matches) {
      motion.reverse();
    } else {
      motion?.cancel();
      motion = animateCard(true);
    }
    if (motion) motion.finished.then(() => dialog.close(), () => dialog.close());
    else dialog.close();
  }

  dialog.querySelector('.repo-close').addEventListener('click', dismiss);
  dialog.addEventListener('cancel', event => { event.preventDefault(); dismiss(); });
  function onBackdrop(event) {
    if (event.target !== dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom;
  }
  let pressedOutside = false;
  dialog.addEventListener('pointerdown', event => { pressedOutside = onBackdrop(event); });
  dialog.addEventListener('click', event => {
    if (pressedOutside && onBackdrop(event)) dismiss();
    pressedOutside = false;
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    motion?.cancel();
    motion = null;
    dialog.classList.remove('is-closing');
    document.documentElement.classList.remove('repo-dialog-open');
    opener?.focus({preventScroll: true});
    opener = null;
  });

  function prepareCard(card) {
    const repo = encodeURIComponent(card.dataset.repository);
    const api = 'https://api.github.com/repos/' + owner + '/' + repo;
    if (typeof dialog.showModal !== 'function') return;
    const link = card.querySelector('.repo-open');
    const button = document.createElement('button');
    button.type = 'button';
    button.className = link.className;
    button.textContent = link.textContent;
    button.setAttribute('aria-label', 'Читать README — ' + card.dataset.repository);
    button.setAttribute('aria-haspopup', 'dialog');
    button.setAttribute('aria-controls', dialog.id);
    link.replaceWith(button);
    const body = document.createElement('div');
    body.className = 'repo-readme-body';
    const languages = document.createElement('div');
    languages.className = 'repo-languages';
    let languagesRequest;
    let loaded = false;
    let loading = false;
    button.addEventListener('click', async () => {
      opener = button;
      document.getElementById('repo-dialog-title').textContent = card.dataset.repository;
      dialog.querySelector('.repo-github').href = link.href;
      content.querySelector('.repo-stack-content').replaceChildren(languages);
      content.querySelector('.repo-readme-slot').replaceChildren(body);
      document.documentElement.classList.add('repo-dialog-open');
      dialog.showModal();
      content.scrollTop = 0;
      motion = animateCard(false);
      if (!languagesRequest) {
        languages.textContent = 'Загружаем статистику…';
        languagesRequest = fetch(api + '/languages', {signal: AbortSignal.timeout(10000)})
          .then(response => {
            if (!response.ok) throw new Error('Language statistics unavailable');
            return response.json();
          })
          .then(data => showLanguages(languages, data))
          .catch(() => {
            languages.textContent = 'Статистика языков временно недоступна.';
            languagesRequest = null;
          });
      }
      if (loaded || loading) return;
      loading = true;
      const status = document.createElement('p');
      status.setAttribute('role', 'status');
      status.textContent = 'Загрузка README…';
      body.replaceChildren(status);
      try {
        const response = await fetch(api + '/readme', {
          headers: {Accept: 'application/vnd.github.html+json'},
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(response.status === 404 ? 'В репозитории нет README.' : 'README временно недоступен.');
        body.replaceChildren(readmeFragment(await response.text(), repo));
        loaded = true;
      } catch (error) {
        status.textContent = error.message === 'В репозитории нет README.' ? error.message : 'README временно недоступен.';
      } finally {
        loading = false;
      }
    });
  }
  const grid = document.querySelector('#repositories .projects');
  const status = document.getElementById('repo-empty');
  grid.hidden = true;
  status.hidden = false;
  status.textContent = 'Загрузка репозиториев…';
  function unavailable() {
    grid.hidden = true;
    status.hidden = false;
    status.textContent = 'Не удалось загрузить портфолио.';
  }
  const cards = new Map();
  for (const card of grid.children) {
    cards.set(card.dataset.repository.toLowerCase(), card);
    prepareCard(card);
  }
  function showPortfolio(repos) {
    const selected = repos.map(({name, description}) => {
      const key = name.toLowerCase();
      let card = cards.get(key);
      if (!card) {
        card = document.createElement('article');
        card.className = 'card';
        card.dataset.repository = name;
        const title = document.createElement('h3');
        title.textContent = name;
        const link = document.createElement('a');
        link.className = 'repo-open';
        link.href = 'https://github.com/' + owner + '/' + encodeURIComponent(name);
        link.target = '_blank'; link.rel = 'noopener noreferrer';
        link.textContent = 'Читать README';
        card.append(title, document.createElement('p'), link);
        prepareCard(card);
        cards.set(key, card);
      }
      card.querySelector('p').textContent = displayName(description);
      return card;
    });
    if (dialog.open && !selected.includes(opener?.closest('[data-repository]'))) dialog.close();
    if (!selected.every((card, i) => grid.children[i] === card) || grid.childElementCount !== selected.length) grid.replaceChildren(...selected);
    grid.hidden = !selected.length;
    status.textContent = 'Пока нет выставленных репозиториев.';
    status.hidden = selected.length !== 0;
  }
  Promise.all([import('./community/client.js'), import('./community/portfolio.js')]).then(([client, model]) => {
    client.observePortfolio(value => {
      try { showPortfolio(model.readPortfolio(value).repos); } catch { unavailable(); }
    }, unavailable);
  }).catch(unavailable);
})();
