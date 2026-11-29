(() => {
  const main = document.getElementById('main');
  if (!main) return;
  let root;
  const queryInput = main.querySelector('#catalog-query');
  if (queryInput) queryInput.value = new URLSearchParams(location.search).get('q') || '';
  const cards = new Map();
  const pending = new WeakSet();
  const cardSelector = '.c_product-item';
  const productPath = href => new URL(href, location.origin).pathname.split('/products/')[1];
  for (const card of document.querySelectorAll('product-facet .c_product-item')) {
    const link = card.querySelector('a.c_product-item__title');
    if (link) cards.set(productPath(link.href), card);
  }

  async function renderCard(item) {
    const link = item.querySelector('a.snize-view-link');
    if (!link || link.origin !== location.origin) return;
    const handle = productPath(link.href);
    if (!handle) return;
    try {
      if (!cards.has(handle)) {
        const url = new URL(link.href);
        url.searchParams.set('view', 'catalog-card');
        cards.set(handle, fetch(url).then(async response => {
          if (!response.ok) throw new Error('Product card unavailable');
          const card = new DOMParser().parseFromString(await response.text(), 'text/html').querySelector(cardSelector);
          if (!card) throw new Error('Product card missing');
          return card;
        }));
      }
      const card = (await cards.get(handle)).cloneNode(true);
      if (!item.isConnected || item.querySelector(cardSelector) || !item.contains(link)) return;
      for (const anchor of card.querySelectorAll('.c_product-item__image,.c_product-item__title')) anchor.href = link.href;
      item.append(card);
      item.classList.add('c_catalog-result');
    } catch {
      cards.delete(handle);
    }
  }
  const visible = new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (entry.isIntersecting) {
        visible.unobserve(entry.target);
        renderCard(entry.target);
      }
    }
  }, { rootMargin: '400px' });

  let spacious = false;
  const button = (text, className) => {
    const element = document.createElement('button');
    element.type = 'button';
    element.className = className;
    element.textContent = text;
    return element;
  };
  function showFilters(opener) {
    const filters = root.querySelector('.snize-filters-sidebar');
    if (!filters?.childElementCount) return;
    const dialog = document.createElement('dialog');
    dialog.className = 'c_catalog-filter-dialog';
    dialog.setAttribute('aria-label', '絞り込み');
    const header = document.createElement('header');
    const heading = document.createElement('strong');
    heading.textContent = '絞り込み';
    const close = button('閉じる', 'c_filter-close');
    const apply = button('結果を表示する', 'c_filter-apply');
    header.append(heading, close);
    filters.before(dialog);
    dialog.append(header, filters, apply);
    const dismiss = () => dialog.close();
    close.onclick = apply.onclick = dismiss;
    dialog.onclick = event => { if (event.target === dialog) {
      const bounds = dialog.getBoundingClientRect();
      if (event.clientX < bounds.left || event.clientX > bounds.right) dismiss();
    }};
    dialog.addEventListener('close', () => {
      dialog.before(filters);
      dialog.remove();
      if (opener.isConnected) opener.focus();
    }, { once: true });
    dialog.showModal();
    close.focus();
  }

  function updateControls() {
    root = main.querySelector('#snize_results');
    if (!root) return;
    for (const panel of root.querySelectorAll('.snize-horizontal-right,.snize-main-panel')) {
      const modes = panel.querySelector(':scope > .snize-main-panel-view-mode');
      if (!modes || modes.nextElementSibling?.classList.contains('c_catalog-view')) continue;
      const controls = document.createElement('div');
      controls.className = 'c_catalog-view';
      const options = [['大きく表示', true], ['標準サイズで表示', false]];
      for (const [name, large] of options) {
        const control = button('', large ? 'c_catalog-large' : 'c_catalog-grid');
        control.setAttribute('aria-label', name);
        control.setAttribute('aria-pressed', String(spacious === large));
        control.onclick = () => {
          spacious = large;
          root.classList.toggle('c_catalog-spacious', large);
          root.querySelectorAll('.c_catalog-view button').forEach(b => b.setAttribute('aria-pressed', String(b.classList.contains('c_catalog-large') === large)));
        };
        controls.append(control);
      }
      modes.after(controls);
      if (panel.classList.contains('snize-horizontal-right') && root.querySelector('.snize-filters-sidebar')?.childElementCount) {
        const filter = button('絞り込み', 'c_catalog-filter');
        filter.setAttribute('aria-haspopup', 'dialog');
        filter.onclick = () => showFilters(filter);
        panel.prepend(filter);
      }
    }
    const countText = root.querySelector('.snize-header b, .snize-main-panel-collection-results-found b, .snize-products-tab-total')?.textContent.trim()
      || root.querySelector('.snize-header')?.textContent.match(/[0-9,]+(?=件)/)?.[0];
    if (countText) {
      const bar = root.querySelector('.snize-horizontal-left') || root.querySelector('.snize-main-panel');
      if (bar) {
        let count = bar.querySelector('.c_catalog-count');
        if (!count) {
          count = document.createElement('span');
          count.className = 'c_catalog-count';
          count.setAttribute('role', 'status');
          bar.prepend(count);
        }
        const label = '全' + countText + '商品';
        if (count.textContent !== label) count.textContent = label;
      }
    }
    for (const sort of root.querySelectorAll('.snize-main-panel-dropdown-button')) sort.setAttribute('aria-label', '並び替え');
    for (const label of root.querySelectorAll('.snize-filter-checkbox span, .snize-product-filters-list .needsclick')) {
      if (label.childElementCount) continue;
      const names = {'In Stock':'在庫あり','Out of stock':'在庫なし','Out of Stock':'在庫なし','No discount':'割引なし'};
      if (names[label.textContent.trim()]) label.textContent = names[label.textContent.trim()];
    }
    for (const item of root.querySelectorAll('li.snize-product')) {
      if (!pending.has(item)) {
        pending.add(item);
        visible.observe(item);
      }
    }
  }
  let frame;
  new MutationObserver(() => {
    if (!frame) frame = requestAnimationFrame(() => { frame = null; updateControls(); });
  }).observe(main, { childList: true, subtree: true });
  updateControls();
})();
