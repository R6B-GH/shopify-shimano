(() => {
  function configureCart() {
    const section = document.querySelector('[data-cart-section]');
    const action = window.Shopify?.actions?.updateCart;
    if (!section || !action?.isDefault()) return;

    let revision = 0;
    action.configure({
      eventTarget: () => section,
      async handler(defaultHandler) {
        const result = await defaultHandler();
        if (result?.userErrors?.length) return result;

        const current = ++revision;
        try {
          const url = new URL(location.href);
          url.searchParams.set('section_id', section.dataset.cartSection);
          const response = await fetch(url, { cache: 'no-store' });
          if (!response.ok) throw new Error('Cart section unavailable');
          const html = new DOMParser().parseFromString(await response.text(), 'text/html');
          if (current !== revision) return result;
          const next = html.querySelector('[data-cart-section]');
          if (!next) throw new Error('Cart section missing');

          // Keep the app block, order note and their active controls mounted.
          if (Boolean(section.querySelector('.cart')) !== Boolean(next.querySelector('.cart'))) {
            location.reload();
          } else {
            for (const selector of ['.line-item-table__list', '[data-cart-totals]', '.page-header__text-wrapper']) {
              const original = section.querySelector(selector);
              const updated = next.querySelector(selector);
              if (original && updated) original.replaceChildren(...updated.childNodes);
            }
            section.dataset.itemCount = next.dataset.itemCount;
            document.querySelectorAll('cart-count').forEach(counter => {
              counter.textContent = next.dataset.itemCount;
            });
          }
        } catch {
          // The write already succeeded. Recover the display without repeating the write.
          if (current === revision) location.reload();
        }
        return result;
      }
    });
  }

  configureCart();
  document.addEventListener('DOMContentLoaded', configureCart, { once: true });
})();
