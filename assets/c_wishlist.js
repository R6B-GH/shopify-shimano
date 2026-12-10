let wishlistSdk;
let refreshFrame;
const wishlistSelector = 'wishlist-action [data-swaction]';

const cardWishlistSelector = '[data-card-wishlist]';
const savedVariants = new Set();
const pendingVariants = new Map();
let cardWishlistReady = false;

function showCardWishlistButton(button) {
  if (!cardWishlistReady) return;
  const selected = savedVariants.has(button.dataset.variantId);
  button.previousElementSibling.hidden = true;
  button.hidden = false;
  button.setAttribute('aria-pressed', String(selected));
  button.setAttribute('aria-label', selected ? button.dataset.removeLabel : button.dataset.addLabel);
  button.setAttribute('aria-busy', String(pendingVariants.has(button.dataset.variantId)));
}

function syncCardWishlistButtons() {
  document.querySelectorAll(cardWishlistSelector).forEach(showCardWishlistButton);
}

window.SwymCallbacks = window.SwymCallbacks || [];
window.SwymCallbacks.push((sdk) => {
  if (!sdk.fetch || !sdk.addToWishList || !sdk.removeFromWishList) return;
  wishlistSdk = sdk;
  const updateSavedVariants = (items) => {
    savedVariants.clear();
    for (const item of items || []) {
      if (item.epi) savedVariants.add(String(item.epi));
    }
    cardWishlistReady = true;
    syncCardWishlistButtons();
  };
  sdk.fetch(updateSavedVariants);
  for (const [eventName, added] of [
    [sdk.JSEvents?.addedToWishlist, true],
    [sdk.JSEvents?.removedFromWishlist, false],
  ]) {
    if (!eventName) continue;
    sdk.evtLayer?.addEventListener(eventName, (event) => {
      const variant = event.detail?.d?.epi;
      if (!variant) return;
      if (added) savedVariants.add(String(variant));
      else savedVariants.delete(String(variant));
      syncCardWishlistButtons();
    });
  }
});

function selectCardColor(button) {
  const card = button.closest('.c_product-item');
  card.querySelectorAll('[data-card-variant]').forEach((swatch) => {
    swatch.setAttribute('aria-pressed', String(swatch === button));
  });

  for (const link of card.querySelectorAll('a.c_product-item__image, a.c_product-item__title')) {
    const url = new URL(link.href);
    url.searchParams.set('variant', button.dataset.cardVariant);
    link.href = url.href;
  }

  const image = card.querySelector('.c_product-item__image img');
  if (image && button.dataset.image) {
    image.alt = button.dataset.imageAlt;
    image.srcset = button.dataset.srcset;
    image.src = button.dataset.image;
    const hoverImage = card.querySelector('.c_product-item__image--hover');
    if (hoverImage) hoverImage.remove();
  }

  const favorite = card.querySelector(cardWishlistSelector);
  if (favorite) {
    favorite.dataset.variantId = button.dataset.cardVariant;
    favorite.dataset.productImage = button.dataset.image || '';
    favorite.nextElementSibling.textContent = '';
    showCardWishlistButton(favorite);
  }

  if (card.closest('[data-wishlist-page]')) {
    card.querySelector('.c_wishlist__purchase')?.remove();
    fillWishlistPurchase(card, new URL(card.querySelector('.c_product-item__title').href));
  }
}

function toggleCardWishlist(button) {
  const variantId = button.dataset.variantId;
  if (!cardWishlistReady || pendingVariants.has(variantId)) return;

  const saved = savedVariants.has(variantId);
  const status = button.nextElementSibling;
  const product = {
    epi: Number(variantId),
    empi: Number(button.dataset.productId),
    du: new URL(button.dataset.productUrl, location.origin).href,
    dt: button.dataset.productTitle,
    iu: button.dataset.productImage ? new URL(button.dataset.productImage, location.origin).href : '',
    source: 'collections-grid',
  };

  status.textContent = '';
  const request = Symbol();
  pendingVariants.set(variantId, request);
  syncCardWishlistButtons();

  const finish = (success) => {
    clearTimeout(timeout);
    if (pendingVariants.get(variantId) !== request) return;
    pendingVariants.delete(variantId);
    if (success) {
      if (saved) savedVariants.delete(variantId);
      else savedVariants.add(variantId);
    } else if (button.dataset.variantId === variantId) {
      status.textContent = button.dataset.errorLabel;
    }
    syncCardWishlistButtons();
  };
  const timeout = setTimeout(() => finish(false), 10000);
  const method = saved ? 'removeFromWishList' : 'addToWishList';
  try {
    wishlistSdk[method](product, () => finish(true), () => finish(false));
  } catch {
    finish(false);
  }
}

document.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-card-variant], button[data-card-wishlist]');
  if (!button || button.disabled) return;
  event.preventDefault();
  event.stopPropagation();
  if (button.hasAttribute('data-card-variant')) selectCardColor(button);
  else toggleCardWishlist(button);
}, true);

function refreshWishlistButtons() {
  if (!wishlistSdk?.initializeActionButtons || refreshFrame) return;
  refreshFrame = requestAnimationFrame(() => {
    refreshFrame = null;
    const pending = document.querySelectorAll(wishlistSelector + '[hidden]');
    if (!pending.length) return;
    wishlistSdk.initializeActionButtons('wishlist-action');
    for (const button of pending) {
      button.previousElementSibling.hidden = true;
      button.hidden = false;
    }
  });
}

window.SwymCallbacks = window.SwymCallbacks || [];
window.SwymCallbacks.push((sdk) => {
  wishlistSdk = sdk;
  refreshWishlistButtons();
});

if (!customElements.get('wishlist-action')) {
  customElements.define('wishlist-action', class extends HTMLElement {
    connectedCallback() {
      const button = this.querySelector(cardWishlistSelector);
      if (button) showCardWishlistButton(button);
      else refreshWishlistButtons();
    }
  });
}

const WISHLIST_LOAD_TIMEOUT = 10000;
const WISHLIST_CARD_MARGIN = '400px';
const WISHLIST_REMOVE_SELECTOR = '.c_wishlist__remove';
const WISHLIST_IMAGE_SELECTOR = '.c_product-item__image';
const WISHLIST_TITLE_SELECTOR = '.c_product-item__title';
function renderWishlistPurchase(card, source, variantId) {
  const purchase = source.querySelector('template[data-wishlist-purchase]')?.content.firstElementChild;
  const link = card.querySelector('.c_product-item__title');
  if (!purchase || !card.isConnected || !link || purchase.dataset.wishlistVariant !== variantId
    || new URL(link.href).searchParams.get('variant') !== variantId) return;
  if (card.querySelector('.c_wishlist__purchase')) return;
  card.append(purchase.cloneNode(true));
}

async function fillWishlistPurchase(card, productUrl) {
  const variantId = productUrl.searchParams.get('variant');
  if (!variantId) return;
  const url = new URL(productUrl);
  url.searchParams.set('view', 'catalog-card');
  try {
    const response = await fetch(url);
    if (!response.ok) return;
    const source = new DOMParser().parseFromString(await response.text(), 'text/html');
    renderWishlistPurchase(card, source, variantId);
  } catch {
    return;
  }
}

const wishlistPage = document.querySelector('[data-wishlist-page]');
let wishlistPageTimeout;

function showWishlistFallback() {
  if (!wishlistPage) return;
  wishlistPage.querySelector('[role="status"]').textContent = 'お気に入り一覧を読み込めませんでした。ページを再読み込みするか、時間をおいてお試しください。';
  wishlistPage.querySelector('[data-wishlist-fallback]').hidden = false;
}

if (wishlistPage) wishlistPageTimeout = setTimeout(showWishlistFallback, WISHLIST_LOAD_TIMEOUT);

// 保存済みの商品URLを、現在の言語のストア内URLに揃える。
function getWishlistProductUrl(item, storeRoot) {
  if (!item.du) return null;
  try {
    const savedUrl = new URL(item.du, storeRoot);
    const handle = savedUrl.pathname.match(/\/products\/([^/]+)\/?$/)?.[1];
    if (!handle || !/^https?:$/.test(savedUrl.protocol)) return null;
    const url = new URL('products/' + handle, storeRoot);
    if (item.epi) url.searchParams.set('variant', item.epi);
    return url;
  } catch {
    return null;
  }
}

// 取得できない商品にも、保存済み画像と解除ボタンを残す。
function showWishlistImage(link, source) {
  if (!source || !/^(https:)?\/\//.test(source)) return;
  const image = document.createElement('img');
  image.src = source;
  image.alt = '';
  image.loading = 'lazy';
  link.replaceChildren(image);
}

// 商品一覧と同じLiquidカードを取得し、Swymの一覧解除ボタンを引き継ぐ。
async function loadWishlistCard(row) {
  const title = row.querySelector(WISHLIST_TITLE_SELECTOR);
  const productUrl = new URL(title.href);
  const cardUrl = new URL(productUrl);
  cardUrl.searchParams.set('view', 'catalog-card');
  try {
    const response = await fetch(cardUrl);
    if (!response.ok || !row.isConnected) return;
    const documentFragment = new DOMParser().parseFromString(await response.text(), 'text/html');
    const card = documentFragment.querySelector('.c_product-item:not(.c_product-item--placeholder)');
    const action = card?.querySelector('wishlist-action');
    if (!action || !row.isConnected) return;

    const remove = row.querySelector(WISHLIST_REMOVE_SELECTOR);
    const restoreFocus = document.activeElement === remove;
    card.querySelector(WISHLIST_TITLE_SELECTOR).href = productUrl.href;
    card.querySelector(WISHLIST_IMAGE_SELECTOR).href = productUrl.href;
    action.replaceWith(remove);
    row.replaceChildren(card);
    renderWishlistPurchase(card, documentFragment, productUrl.searchParams.get('variant'));
    if (restoreFocus) remove.focus();
  } catch {
    // 保存済みのカードはそのまま操作できる。
  }
}

window.SwymCallbacks.push((sdk) => {
  const page = wishlistPage;
  if (!page) return;
  if (!sdk.fetchLists) {
    clearTimeout(wishlistPageTimeout);
    showWishlistFallback();
    return;
  }
  const message = page.querySelector('[role="status"]');
  const grid = page.querySelector('.c_wishlist-grid');
  const fallback = page.querySelector('[data-wishlist-fallback]');
  const deleteError = page.querySelector('[data-wishlist-delete-error]');
  const cardTemplate = page.querySelector('[data-wishlist-card]');
  const storeRoot = new URL(page.dataset.wishlistRoot.replace(/\/?$/, '/'), location.origin);
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      loadWishlistCard(target);
    }
  }, {rootMargin: WISHLIST_CARD_MARGIN});

  // 解除後の件数を一覧と同時に更新する。
  function updateWishlistCount() {
    const count = grid.children.length;
    message.textContent = count ? count + '件のお気に入り' : 'お気に入りに登録した商品はありません。';
  }

  // 同じ商品が複数リストにあるときはすべて解除し、失敗した分だけ再試行できるようにする。
  async function removeWishlistItem(row, remove, product) {
    const {entries} = product;
    if (!sdk.deleteFromList || entries.some(entry => !entry.lid)) {
      deleteError.hidden = false;
      return;
    }
    deleteError.hidden = true;
    const restoreFocus = document.activeElement === remove;
    remove.disabled = true;
    const results = await Promise.allSettled(entries.map(({lid, item}) => new Promise((resolve, reject) => {
      sdk.deleteFromList(lid, {epi: item.epi, empi: item.empi, du: item.du}, resolve, reject);
    })));

    product.entries = entries.filter((entry, index) => results[index].status === 'rejected');
    if (product.entries.length) {
      remove.disabled = false;
      deleteError.hidden = false;
      if (restoreFocus && document.activeElement === document.body) remove.focus();
      return;
    }
    const nextRow = row.nextElementSibling || row.previousElementSibling;
    row.remove();
    observer.unobserve(row);
    updateWishlistCount();
    if (restoreFocus && document.activeElement === document.body) {
      const nextControl = nextRow?.querySelector(WISHLIST_REMOVE_SELECTOR + ':enabled') || page.querySelector('.c_wishlist__all-products');
      nextControl.focus();
    }
  }

  sdk.fetchLists({
    errorFn() {
      clearTimeout(wishlistPageTimeout);
      showWishlistFallback();
    },
    callbackFn(lists) {
      clearTimeout(wishlistPageTimeout);
      fallback.hidden = true;
      const products = new Map();
      for (const list of lists || []) {
        for (const item of list.listcontents || []) {
          const url = getWishlistProductUrl(item, storeRoot);
          if (!url) continue;
          const key = String(item.empi || url.pathname);
          if (!products.has(key)) products.set(key, {item, url, entries: []});
          products.get(key).entries.push({lid: list.lid, item});
        }
      }

      observer.disconnect();
      grid.replaceChildren();
      for (const product of products.values()) {
        const {item, url} = product;
        const row = cardTemplate.content.firstElementChild.cloneNode(true);
        const title = row.querySelector(WISHLIST_TITLE_SELECTOR);
        const image = row.querySelector(WISHLIST_IMAGE_SELECTOR);
        const remove = row.querySelector(WISHLIST_REMOVE_SELECTOR);
        title.href = url.href;
        title.textContent = item.dt || '商品を見る';
        image.href = url.href;
        showWishlistImage(image, item.iu);
        remove.setAttribute('aria-label', (item.dt || '商品') + 'をお気に入りから削除');
        remove.addEventListener('click', () => removeWishlistItem(row, remove, product));
        grid.append(row);
        observer.observe(row);
      }
      updateWishlistCount();
    }
  });
});
