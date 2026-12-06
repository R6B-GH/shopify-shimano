let wishlistSdk;
let refreshFrame;
const wishlistSelector = 'wishlist-action [data-swaction]';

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
      refreshWishlistButtons();
    }
  });
}

const wishlistPage = document.querySelector('[data-wishlist-page]');
let wishlistPageTimeout;

function showWishlistFallback() {
  if (!wishlistPage) return;
  wishlistPage.querySelector('[role="status"]').textContent = 'お気に入り一覧を読み込めませんでした。ページを再読み込みするか、時間をおいてお試しください。';
  wishlistPage.querySelector('[data-wishlist-fallback]').hidden = false;
}

if (wishlistPage) wishlistPageTimeout = setTimeout(showWishlistFallback, 10000);

window.SwymCallbacks.push((sdk) => {
  const page = wishlistPage;
  if (!page) return;
  if (!sdk.fetchLists) {
    clearTimeout(wishlistPageTimeout);
    showWishlistFallback();
    return;
  }
  const message = page.querySelector('[role="status"]');
  const grid = page.querySelector('ul');
  const fallback = page.querySelector('[data-wishlist-fallback]');
  const productDetails = new Map();

  function appendImage(link, source) {
    if (!source || !/^(https:)?\/\//.test(source)) return;
    const image = document.createElement('img');
    image.src = source;
    image.alt = '';
    image.loading = 'lazy';
    link.prepend(image);
  }

  function loadMissingImage(link, item, url) {
    const match = url.pathname.match(/\/products\/([^/]+)\/?$/);
    if (!match) return;
    const path = `/products/${match[1]}.js`;
    if (!productDetails.has(path)) {
      productDetails.set(path, fetch(path, {credentials: 'same-origin'})
        .then(response => response.ok ? response.json() : null)
        .catch(() => null));
    }
    productDetails.get(path).then(product => {
      if (!product || !link.isConnected) return;
      const variant = product.variants?.find(value => String(value.id) === String(item.epi));
      appendImage(link, variant?.featured_image?.src || product.featured_image || product.images?.[0]);
    });
  }

  function loadWishlist() {
    sdk.fetchLists({
      errorFn() {
        clearTimeout(wishlistPageTimeout);
        showWishlistFallback();
      },
      callbackFn(lists) {
      clearTimeout(wishlistPageTimeout);
      fallback.hidden = true;
      const items = new Map();
      for (const list of lists || []) {
        for (const item of list.listcontents || []) {
          if (!item.du) continue;
          let url;
          try { url = new URL(item.du, location.origin); } catch { continue; }
          if (!/^https?:$/.test(url.protocol) || !url.pathname.includes('/products/')) continue;
          const key = item.empi || url.pathname;
          if (!items.has(key)) items.set(key, {item, url, entries: []});
          items.get(key).entries.push({lid: list.lid, item});
        }
      }
      grid.replaceChildren();
      for (const {item, url, entries} of items.values()) {
        const row = document.createElement('li');
        const link = document.createElement('a');
        link.href = location.origin + url.pathname;
        if (item.epi) link.search = new URLSearchParams({variant: item.epi});
        if (item.iu && /^(https:)?\/\//.test(item.iu)) appendImage(link, item.iu);
        else loadMissingImage(link, item, url);
        link.append(document.createTextNode(item.dt || '商品を見る'));
        row.append(link);
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'link';
        remove.textContent = 'お気に入りから削除';
        remove.setAttribute('aria-label', `${item.dt || '商品'}をお気に入りから削除`);
        remove.addEventListener('click', () => {
          if (!sdk.deleteFromList || entries.some(entry => !entry.lid)) {
            showWishlistFallback();
            return;
          }
          remove.disabled = true;
          let remaining = entries.length;
          let failed = false;
          for (const entry of entries) {
            sdk.deleteFromList(entry.lid, {
              epi: entry.item.epi, empi: entry.item.empi, du: entry.item.du
            }, () => {
              remaining -= 1;
              if (!remaining && !failed) loadWishlist();
            }, () => {
              failed = true;
              remove.disabled = false;
              message.textContent = '削除できませんでした。時間をおいてもう一度お試しください。';
              fallback.hidden = false;
            });
          }
        });
        row.append(remove);
        grid.append(row);
      }
      message.textContent = grid.children.length ? grid.children.length + '件のお気に入り' : 'お気に入りに登録した商品はありません。';
      }
    });
  }
  loadWishlist();
});
