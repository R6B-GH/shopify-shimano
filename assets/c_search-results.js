(() => {
  const main = document.getElementById('main');
  if (!main) return;
  let root;
  const queryInput = main.querySelector('#catalog-query');
  if (queryInput) {
    queryInput.value = new URLSearchParams(location.search).get('q') || '';
    queryInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.isComposing || event.keyCode === 229) return;
      if (queryInput.getAttribute('aria-expanded') === 'true' && queryInput.getAttribute('aria-activedescendant')) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      queryInput.form.requestSubmit();
    }, true);
  }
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
  let filtersOpen = false;
  function updateDrawer() {
    const sidebar = root?.querySelector(':scope > .snize-filters-sidebar');
    if (!sidebar || !filtersOpen) return;
    sidebar.setAttribute('role', 'dialog');
    sidebar.setAttribute('aria-modal', 'true');
    sidebar.setAttribute('aria-label', '絞り込み');
    root.classList.add('c_catalog-filters-open');
    if (!sidebar.querySelector('.c_filter-close')) {
      const header = document.createElement('header');
      const heading = document.createElement('strong');
      heading.textContent = '絞り込み';
      header.append(heading, button('閉じる', 'c_filter-close'));
      sidebar.prepend(header);
      sidebar.append(button('結果を表示する', 'c_filter-apply'));
    }
  }
  function hideFilters() {
    filtersOpen = false;
    document.documentElement.classList.remove('c_catalog-drawer-open');
    root?.classList.remove('c_catalog-filters-open');
    const sidebar = root?.querySelector(':scope > .snize-filters-sidebar');
    for (const attr of ['role', 'aria-modal', 'aria-label']) sidebar?.removeAttribute(attr);
    sidebar?.querySelector('.c_filter-close')?.parentElement.remove();
    sidebar?.querySelector('.c_filter-apply')?.remove();
    root?.querySelector('.c_catalog-filter')?.focus();
  }
  document.addEventListener('click', event => {
    if (event.target.closest('.c_catalog-filter')) {
      filtersOpen = true;
      document.documentElement.classList.add('c_catalog-drawer-open');
      updateDrawer();
      root.querySelector('.c_filter-close')?.focus();
    } else if (filtersOpen && (!event.target.closest('.snize-filters-sidebar') || event.target.closest('.c_filter-close,.c_filter-apply'))) {
      hideFilters();
    }
  });
  document.addEventListener('keydown', event => {
    if (!filtersOpen) return;
    if (event.key === 'Escape') hideFilters();
    if (event.key === 'Tab') {
      const first = root.querySelector('.c_filter-close'), last = root.querySelector('.c_filter-apply');
      if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  });
  function updateControls() {
    root = main.querySelector('#snize_results');
    if (!root) return;
    updateDrawer();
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
        panel.prepend(filter);
      }
    }
    const countText = root.querySelector('.snize-header b, .snize-main-panel-collection-results-found b, .snize-products-tab-total')?.textContent.match(/[0-9][0-9,]*/)?.[0]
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
    for (const sort of root.querySelectorAll('.snize-main-panel-dropdown-button')) sort.setAttribute('aria-label', '並べ替え');
    for (const scope of [root, document.querySelector('#snize-modal-mobile-filters-dialog')].filter(Boolean)) {
      for (const input of scope.querySelectorAll('input.snize-product-filters-checkbox')) {
        const labels = {'In Stock':'在庫あり','Out of Stock':'在庫なし','Out of stock':'在庫なし','No discount':'割引なし'};
        const japanese = labels[input.value];
        const label = input.closest('label');
        if (!japanese || !label) continue;
        const text = Array.from(label.querySelectorAll('span.needsclick')).flatMap(span => Array.from(span.childNodes))
          .find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim() === input.value);
        if (text) text.textContent = japanese;
        const count = label.querySelector('.snize-filter-variant-count')?.textContent;
        input.setAttribute('aria-label', count ? japanese + '、' + count + '件' : japanese);
      }
      for (const field of scope.querySelectorAll('input.snize-price-range-input')) {
        const title = field.classList.contains('snize-range-min-price') ? '最低価格' : '最高価格';
        field.placeholder = title;
        for (const label of field.labels || []) if (label.textContent !== title) label.textContent = title;
      }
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
  }).observe(document.body, { childList: true, subtree: true });
  updateControls();
})();
