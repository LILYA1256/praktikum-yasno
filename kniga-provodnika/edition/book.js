(() => {
  const leaves = [...document.querySelectorAll('.leaf')];
  const byId = new Map(leaves.map((leaf, index) => [leaf.id, index]));
  const payloads = JSON.parse(document.getElementById('payloads').textContent);
  const searchDialog = document.getElementById('search-dialog');
  const contentsDialog = document.getElementById('contents-dialog');
  const input = document.getElementById('search-input');
  const status = document.getElementById('search-status');
  const results = document.getElementById('results');
  const previous = document.getElementById('previous');
  const next = document.getElementById('next');
  const progress = document.querySelector('#progress b');
  const counter = document.getElementById('counter');
  const storagePrefix = 'maslova.provodnik.2026.';
  let current = -1;
  let showLarge = false;
  let searchIndex;

  function getSaved(key, fallback = '') {
    try {
      return localStorage.getItem(storagePrefix + key) ?? fallback;
    } catch {
      return fallback;
    }
  }

  function store(key, value) {
    try {
      localStorage.setItem(storagePrefix + key, value);
    } catch {
      return;
    }
  }

  function loadAtlas(leaf) {
    for (const frame of leaf.querySelectorAll('[data-frame]:not([src])')) {
      frame.src = payloads[frame.dataset.frame].frame;
    }
  }

  function readHash() {
    try {
      return decodeURIComponent(location.hash.slice(1));
    } catch {
      return '';
    }
  }

  function openPage(index, anchor, focus = false) {
    const leaf = leaves[index] || leaves[0];
    const changed = index !== current;
    if (changed) {
      if (current >= 0) leaves[current].hidden = true;
      current = index;
      leaf.hidden = false;
      leaf.classList.remove('entering');
      requestAnimationFrame(() => leaf.classList.add('entering'));
      loadAtlas(leaf);
      previous.disabled = current === 0;
      next.disabled = current >= leaves.length - 1;
      counter.textContent = current === 0 ? 'Обложка' : current + ' / ' + (leaves.length - 1);
      progress.style.width = 100 * current / (leaves.length - 1) + '%';
      document.querySelector('.toc a[aria-current]')?.removeAttribute('aria-current');
      document.querySelector('.toc a[href="#' + leaf.id + '"]')?.setAttribute('aria-current', 'page');
    }
    const target = anchor && leaf.querySelector('#' + CSS.escape(anchor));
    if (target) {
      let ancestor = target.closest('details');
      while (ancestor) {
        ancestor.open = true;
        ancestor = ancestor.parentElement.closest('details');
      }
    }
    if (focus) {
      leaf.querySelector('h1')?.focus({preventScroll: true});
    }
    if (target) {
      target.scrollIntoView({block: 'start'});
    } else {
      window.scrollTo(0, 0);
    }
  }

  function go(id, anchor = '', focus = true) {
    const index = byId.get(id);
    if (index === undefined) return;
    const hash = '#' + id + (anchor ? '/' + anchor : '');
    if (readHash() !== hash.slice(1)) {
      try {
        history.pushState(null, '', hash);
      } catch {
        location.hash = hash;
      }
    }
    openPage(index, anchor, focus);
  }

  function followHash() {
    const [page, anchor] = readHash().split('/');
    openPage(byId.get(page) ?? 0, anchor);
  }

  function pageTurn(direction) {
    const target = leaves[current + direction];
    if (target) go(target.id);
  }

  previous.addEventListener('click', () => pageTurn(-1));
  next.addEventListener('click', () => pageTurn(1));
  window.addEventListener('popstate', followHash);
  window.addEventListener('hashchange', followHash);

  function download(key) {
    const file = payloads[key];
    if (!file?.url) return;
    const link = document.createElement('a');
    link.href = file.url;
    link.download = file.name;
    document.body.append(link);
    link.click();
    link.remove();
  }

  document.addEventListener('click', event => {
    const item = event.target.closest('button, a[href^="#"]');
    if (!item) return;
    if (item.dataset.dialog) {
      const dialog = document.getElementById(item.dataset.dialog);
      dialog.showModal();
      if (dialog === searchDialog) input.focus();
    } else if (item.dataset.download) {
      download(item.dataset.download);
    } else if (item.dataset.page) {
      searchDialog.close();
      go(item.dataset.page, item.dataset.anchor || '');
    } else if (item.matches('a[href^="#"]')) {
      const key = item.hash.slice(1);
      if (!byId.has(key)) return;
      event.preventDefault();
      if (contentsDialog.open) contentsDialog.close();
      go(key);
    }
  });

  window.addEventListener('message', event => {
    const frame = leaves[current]?.querySelector('[data-frame="a-akashi"]');
    if (!frame || event.origin !== location.origin || event.source !== frame.contentWindow) return;
    if (event.data?.bookPage === 'laws' && event.data.anchor === 'first-pdf') {
      go('laws', 'first-pdf');
    }
  });

  document.addEventListener('keydown', event => {
    if (event.ctrlKey || event.altKey || event.metaKey || event.shiftKey) return;
    if (document.querySelector('dialog[open]')) return;
    if (event.target.closest('input,textarea,select,iframe,[contenteditable]')) return;
    if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
      event.preventDefault();
      pageTurn(event.key === 'ArrowLeft' ? -1 : 1);
    }
  });

  const textSize = document.getElementById('text-size');
  function setTextSize(value) {
    showLarge = value;
    document.body.classList.toggle('larger', value);
    textSize.setAttribute('aria-pressed', String(value));
    store('larger', String(value));
  }
  setTextSize(getSaved('larger') === 'true');
  textSize.addEventListener('click', () => setTextSize(!showLarge));

  document.querySelectorAll('[data-save]').forEach(field => {
    if (field.type === 'checkbox') {
      field.checked = getSaved(field.dataset.save) === 'true';
    } else {
      field.value = getSaved(field.dataset.save);
    }
    field.addEventListener('input', () => {
      if (!field.validity.valid) return;
      store(field.dataset.save, field.type === 'checkbox' ? String(field.checked) : field.value);
    });
  });

  const normalize = s => s.toLocaleLowerCase('ru').replaceAll('ё', 'е').replace(/\s+/gu, ' ').trim();

  function buildSearchIndex() {
    const groups = [];
    for (const leaf of leaves.slice(1)) {
      const blocks = leaf.querySelectorAll('.prose h1, .prose h2, .prose h3, .prose h4, .prose p, .prose li, .prose summary, .prose tr, .prose label, .prose legend');
      for (const block of blocks) {
        const text = block.textContent.replace(/\s+/gu, ' ').trim();
        if (text.length < 3) continue;
        if (!block.id) block.id = 'find-' + groups.length;
        groups.push({page: leaf.id, number: leaf.dataset.number, title: leaf.dataset.title,
                     anchor: block.id, text, normalized: normalize(text)});
      }
    }
    return groups;
  }

  function search() {
    const query = normalize(input.value);
    results.replaceChildren();
    if (query.length < 2) {
      status.textContent = 'Введите хотя бы два символа.';
      return;
    }
    searchIndex ??= buildSearchIndex();
    const matches = searchIndex.filter(item => item.normalized.includes(query));
    status.textContent = matches.length > 100 ? 'Показаны первые 100 совпадений.' : (
                          matches.length ? 'Совпадений: ' + matches.length : 'Совпадений нет.');
    for (const item of matches.slice(0, 100)) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'result';
      button.dataset.page = item.page;
      button.dataset.anchor = item.anchor;
      button.textContent = item.title + ' · стр. ' + item.number;
      const snippet = document.createElement('small');
      const start = item.normalized.indexOf(query);
      const sliceStart = Math.max(0, start - 65);
      const sliceEnd = Math.min(item.text.length, start + query.length + 94);
      const emphasis = document.createElement('mark');
      emphasis.textContent = item.text.slice(start, start + query.length);
      snippet.append((sliceStart ? '…' : '') + item.text.slice(sliceStart, start), emphasis,
                     item.text.slice(start + query.length, sliceEnd) + (sliceEnd < item.text.length ? '…' : ''));
      button.append(snippet);
      results.append(button);
    }
  }

  input.addEventListener('input', search);
  document.getElementById('search-form').addEventListener('submit', event => {
    event.preventDefault();
    search();
  });
  // Assign stable result anchors before restoring a search-result link.
  searchIndex = buildSearchIndex();
  followHash();
})();
