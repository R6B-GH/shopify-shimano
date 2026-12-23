(() => {
  const main = document.getElementById('main');
  if (!main) return;
  const isCollection = document.body.dataset.pageType === 'collection';
  const mobile = window.matchMedia('(max-width: 740px)');
  const FILTER_LABELS = new Map([
    ['In Stock', '在庫あり'], ['Out of Stock', '在庫なし'], ['Out of stock', '在庫なし'],
    ['Pre-order', '予約'], ['No discount', '割引なし']
  ]);
  const facetRanks = new Map([
    ['販売タイプ', 1], ['販売種別', 1], ['在庫状況', 2], ['性別', 3],
    ['カテゴリー', 4], ['カテゴリ', 4], ['価格', 5], ['カラー', 6], ['色', 6], ['サイズ', 7]
  ]);
  const indexedFacetRanks = { stock_status: 2, product_type: 4, price: 5,
    filter_option_2c9f66a4492e0de878125477485d750b: 6, filter_option_832d2f57baf6787cabbf861eb6b07253: 7 };
  const listedColors = new Map();
  const collapsedMobileFacets = new Set();
  const colorSettings = document.getElementById('c-catalog-colors');
  if (isCollection && colorSettings) {
    for (const line of (JSON.parse(colorSettings.textContent) || '').split('\n')) {
      const separator = line.indexOf(':');
      if (separator < 0) continue;
      const name = line.slice(0, separator).trim().toLowerCase();
      const color = line.slice(separator + 1).trim();
      if (CSS.supports('color', color)) listedColors.set(name, color);
    }
  }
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
  const firstFilterSelector = isCollection ? '.c_filter-clear' : '.c_filter-close';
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
      const close = button('閉じる', 'c_filter-close');
      if (isCollection) {
        const clear = button('条件をクリア', 'c_filter-clear');
        clear.onclick = () => root.querySelector('.snize-product-filters-reset-all')?.click();
        close.textContent = '×';
        close.setAttribute('aria-label', '閉じる');
        header.append(heading, clear, close);
      } else {
        header.append(heading, close);
      }
      sidebar.prepend(header);
      sidebar.append(button(isCollection ? '絞り込む' : '結果を表示する', 'c_filter-apply'));
    }
    if (isCollection) {
      const originalChips = [...root.querySelectorAll('.snize-filter-button:not(.snize-clear-all-button)')];
      let chips = sidebar.querySelector('.c_catalog-filter-chips');
      if (!chips) {
        chips = document.createElement('div');
        chips.className = 'c_catalog-filter-chips';
        sidebar.querySelector('header').after(chips);
      }
      const labels = originalChips.map(item => {
        const label = item.querySelector('.snize-clear-the-filter')?.textContent.trim() || '';
        return FILTER_LABELS.get(label) || label;
      });
      const signature = JSON.stringify(labels);
      if (chips.dataset.values !== signature) {
        chips.dataset.values = signature;
        chips.replaceChildren(...labels.map((label, index) => {
          const chip = button(label + ' ×', 'c_catalog-filter-chip');
          chip.onclick = () => [...root.querySelectorAll('.snize-filter-button:not(.snize-clear-all-button)')][index]
            ?.querySelector('.snize-product-filters-clear')?.click();
          return chip;
        }));
      }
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
      root.querySelector(firstFilterSelector)?.focus();
    } else if (filtersOpen && (!event.target.closest('.snize-filters-sidebar,.snize-product-filters-reset-all') || event.target.closest('.c_filter-close,.c_filter-apply'))) {
      hideFilters();
    }
  });
  document.addEventListener('keydown', event => {
    if (!filtersOpen) return;
    if (event.key === 'Escape') hideFilters();
    if (event.key === 'Tab') {
      const first = root.querySelector(firstFilterSelector);
      const last = root.querySelector('.c_filter-apply');
      if ((event.shiftKey && document.activeElement === first) || (!event.shiftKey && document.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    }
  });
  function styleCollectionFilters(dialog) {
    if (!isCollection || !dialog) return;
    const groups = dialog.querySelectorAll('.snize-product-filters-block[id^="snize_filters_block_"], .snize-product-filters-header[id^="snize_product_filter_header_"]');
    for (const group of groups) {
      const mobileHeader = group.classList.contains('snize-product-filters-header');
      const prefix = mobileHeader ? 'snize_product_filter_header_' : 'snize_filters_block_';
      const key = group.id.slice(prefix.length);
      const title = group.querySelector('.snize-product-filters-title > span, .snize-product-filters-title');
      const name = title?.textContent.trim().replace(/[,，]\s*[￥¥]$/, '');
      const rank = facetRanks.get(name) || indexedFacetRanks[key] || 0;
      const panel = mobileHeader ? group.nextElementSibling : group;
      group.dataset.catalogFacet = String(rank);
      group.style.order = rank || 99;
      if (mobileHeader && panel?.classList.contains('snize-product-filter-container')) {
        panel.dataset.catalogFacet = String(rank);
        panel.style.order = rank || 99;
        if (rank && mobile.matches) {
          const control = group.querySelector('.snize-product-filter-header-button');
          const expanded = !collapsedMobileFacets.has(key);
          const value = String(expanded);
          if (control?.getAttribute('aria-expanded') !== value) control?.setAttribute('aria-expanded', value);
          panel.classList.toggle('c_catalog-facet-expanded', expanded);
        }
      }
      if (rank === 6) {
        for (const input of panel?.querySelectorAll('input.snize-product-filters-checkbox') || []) {
          const label = input.closest('label');
          const color = listedColors.get(input.value.trim().toLowerCase());
          if (!label || !color) continue;
          label.classList.add('c_catalog-color-option');
          label.style.setProperty('--catalog-swatch', color);
          label.title = input.value;
        }
      }
    }
    for (const field of dialog.querySelectorAll('input.snize-price-range-input')) {
      const placeholder = field.classList.contains('snize-range-min-price') ? '￥下限なし' : '￥上限なし';
      if (field.placeholder !== placeholder) field.placeholder = placeholder;
    }
    for (const delimiter of dialog.querySelectorAll('.snize-range-divider')) {
      if (delimiter.textContent !== '〜') delimiter.textContent = '〜';
    }
    const apply = dialog.querySelector('.snize-product-filters-show-products');
    if (apply && apply.textContent !== '絞り込む') apply.textContent = '絞り込む';
    const clear = dialog.querySelector('.snize-product-filters-buttons-container .snize-product-filters-reset-all');
    if (clear && clear.textContent !== '条件をクリア') clear.textContent = '条件をクリア';
  }

  if (isCollection) {
    document.addEventListener('click', event => {
      const control = event.target.closest('#snize-modal-mobile-filters-dialog .snize-product-filter-header-button');
      const group = control?.closest('[data-catalog-facet]');
      if (!group || group.dataset.catalogFacet === '0' || !mobile.matches) return;
      event.preventDefault();
      event.stopPropagation();
      const key = group.id.slice('snize_product_filter_header_'.length);
      if (collapsedMobileFacets.has(key)) collapsedMobileFacets.delete(key);
      else collapsedMobileFacets.add(key);
      styleCollectionFilters(group.closest('#snize-modal-mobile-filters-dialog'));
    }, true);
  }
  const observedPriceElements = new Set();
  const priceSliderObserver = new ResizeObserver(entries => {
    for (const { target } of entries) {
      const wrapper = target.closest('.snize-price-range-slider');
      const input = wrapper?.querySelector('input.snize-range-slider');
      const slider = wrapper?.querySelector('.slider-container');
      const pointer = slider?.querySelector('.pointer.high');
      const searchanise = window.Searchanise?.$;
      if (!input || !slider || !pointer || !searchanise?.fn?.jRange || !searchanise.data(input, 'plugin_jRange')) continue;
      const width = Math.floor(wrapper.clientWidth - pointer.offsetWidth / 2);
      if (width <= 0 || slider.offsetWidth === width) continue;
      slider.style.width = `${width}px`;
      searchanise(input).jRange('setValue', input.value);
    }
  });

  function observePriceSliders() {
    if (document.body.dataset.pageType !== 'collection') return;
    const selector = ':is(#snize_results, #snize-modal-mobile-filters-dialog) .snize-price-range-slider';
    const elements = new Set(document.querySelectorAll(`${selector}, ${selector} > .slider-container`));
    for (const element of observedPriceElements) {
      if (elements.has(element)) continue;
      priceSliderObserver.unobserve(element);
      observedPriceElements.delete(element);
    }
    for (const element of elements) {
      if (observedPriceElements.has(element)) continue;
      observedPriceElements.add(element);
      priceSliderObserver.observe(element);
    }
  }

  function updateControls() {
    observePriceSliders();
    root = main.querySelector('#snize_results');
    if (!root) return;
    updateDrawer();
    styleCollectionFilters(root.querySelector(':scope > .snize-filters-sidebar'));
    styleCollectionFilters(document.getElementById('snize-modal-mobile-filters-dialog'));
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
        const japanese = FILTER_LABELS.get(input.value);
        const label = input.closest('label');
        if (!japanese || !label) continue;
        const text = Array.from(label.querySelectorAll('span.needsclick')).flatMap(span => Array.from(span.childNodes))
          .find(node => node.nodeType === Node.TEXT_NODE && node.textContent.trim() === input.value);
        if (text) text.textContent = japanese;
        const count = label.querySelector('.snize-filter-variant-count')?.textContent;
        input.setAttribute('aria-label', !isCollection && count ? japanese + '、' + count + '件' : japanese);
      }
      for (const field of scope.querySelectorAll('input.snize-price-range-input')) {
        const title = field.classList.contains('snize-range-min-price') ? '最低価格' : '最高価格';
        if (!isCollection) field.placeholder = title;
        field.setAttribute('aria-label', title);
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
