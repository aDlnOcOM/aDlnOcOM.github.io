'use strict';
(() => {
  const owner = 'aDlnOcOM';
  const colours = ['#326951', '#466a9e', '#a46a21', '#64716b'];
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
          if (href) element.href = href;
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
    if (!data || typeof data !== 'object' || Array.isArray(data)) return;
    const languages = Object.entries(data).filter(([, bytes]) => Number.isFinite(bytes) && bytes > 0)
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
    if (!languages.length) return;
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
      item.append(dot, name + ' ', format.format(ratio));
      legend.append(item);
      return segment;
    });
    pie.style.backgroundImage = 'conic-gradient(' + stops.join(', ') + ')';
    target.replaceChildren(pie, legend);
  }

  for (const card of document.querySelectorAll('[data-repository]')) {
    const repo = encodeURIComponent(card.dataset.repository);
    const api = 'https://api.github.com/repos/' + owner + '/' + repo;
    const languages = card.querySelector('.repo-languages');
    fetch(api + '/languages', {signal: AbortSignal.timeout(10000)})
      .then(response => response.ok ? response.json() : null)
      .then(data => showLanguages(languages, data))
      .catch(() => {});

    const details = card.querySelector('.repo-readme');
    const body = card.querySelector('.repo-readme-body');
    let loaded = false;
    let loading = false;
    details.addEventListener('toggle', async () => {
      if (!details.open || loaded || loading) return;
      loading = true;
      body.textContent = 'Загрузка README…';
      try {
        const response = await fetch(api + '/readme', {
          headers: {Accept: 'application/vnd.github.html+json'},
          signal: AbortSignal.timeout(10000),
        });
        if (!response.ok) throw new Error(response.status === 404 ? 'В репозитории нет README.' : 'README временно недоступен.');
        body.replaceChildren(readmeFragment(await response.text(), repo));
        loaded = true;
      } catch (error) {
        const link = document.createElement('a');
        link.href = 'https://github.com/' + owner + '/' + repo + '#readme';
        link.textContent = 'Открыть на GitHub';
        body.replaceChildren(error.message === 'В репозитории нет README.' ? error.message + ' ' : 'README временно недоступен. ', link);
      } finally {
        loading = false;
      }
    });
  }
})();
