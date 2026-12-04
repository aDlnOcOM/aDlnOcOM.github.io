'use strict';
(() => {
  const owner = 'aDlnOcOM';
  const colours = ['#0c2b24', '#ffd05f', '#8665a0', '#a1ddf1'];
  const format = new Intl.NumberFormat('ru', {style: 'percent', maximumFractionDigits: 1});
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

    const pie = document.createElement('span');
    pie.className = 'repo-pie';
    pie.setAttribute('aria-hidden', 'true');
    const legend = document.createElement('ul');
    legend.className = 'repo-legend';
    legend.setAttribute('aria-label', 'Распределение языков');
    let position = 0;
    const stops = top.map(([name, bytes], index) => {
      const ratio = bytes / total;
      const end = index === top.length - 1 ? 100 : position + ratio * 100;
      const segment = colours[index] + ' ' + position + '% ' + end + '%';
      position = end;
      const item = document.createElement('li');
      const dot = document.createElement('span');
      dot.style.backgroundColor = colours[index];
      dot.className = 'repo-language-dot';
      dot.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span');
      label.textContent = name;
      const value = document.createElement('strong');
      if (ratio < 0.001) value.textContent = '< ' + format.format(0.001);
      else if (ratio < 1 && format.format(ratio) === format.format(1)) value.textContent = '> ' + format.format(0.999);
      else value.textContent = format.format(ratio);
      item.append(dot, label, value);
      legend.append(item);
      return segment;
    });
    pie.style.backgroundImage = 'conic-gradient(' + stops.join(', ') + ')';
    target.replaceChildren(pie, legend);
  }

  const dialog = document.getElementById('repo-dialog');
  const content = dialog.querySelector('.repo-dialog-content');
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let opener = null;
  let motion = null;

  function animateCard(closing) {
    if (reducedMotion.matches || !dialog.animate) return null;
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

  for (const card of document.querySelectorAll('[data-repository]')) {
    const repo = encodeURIComponent(card.dataset.repository);
    const api = 'https://api.github.com/repos/' + owner + '/' + repo;
    if (typeof dialog.showModal !== 'function') continue;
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
})();
