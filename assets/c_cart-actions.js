(() => {
  let revision = 0;

  async function refreshCartSection(section) {
    const current = ++revision;
    try {
      const url = new URL(location.href);
      url.searchParams.set('section_id', section.dataset.cartSection);
      const response = await fetch(url, { cache: 'no-store' });
      if (!response.ok) throw new Error('Cart section unavailable');
      const html = new DOMParser().parseFromString(await response.text(), 'text/html');
      if (current !== revision) return;
      const next = html.querySelector('[data-cart-section]');
      if (!next) throw new Error('Cart section missing');

      if (!next.querySelector('.cart')) {
        // Render the empty cart without navigating away from the wishlist prompt.
        section.replaceChildren(...next.childNodes);
      } else if (!section.querySelector('.cart')) {
        // Reload when app blocks need to be mounted in a newly populated cart.
        location.reload();
        return;
      } else {
        // Keep the gift app block and order note mounted while updating the cart.
        for (const selector of ['.line-item-table__list', '[data-cart-totals]', '.page-header__text-wrapper']) {
          const original = section.querySelector(selector);
          const updated = next.querySelector(selector);
          if (original && updated) original.replaceChildren(...updated.childNodes);
        }
      }
      section.dataset.itemCount = next.dataset.itemCount;
      document.querySelectorAll('cart-count').forEach(counter => {
        counter.textContent = next.dataset.itemCount;
      });
    } catch {
      // The cart write already succeeded. Recover the display without repeating it.
      if (current === revision) location.reload();
    }
  }

  document.addEventListener('cart:page-refresh', event => {
    const section = document.querySelector('[data-cart-section]');
    if (!section) return;
    event.preventDefault();
    refreshCartSection(section);
  });

  function configureCart() {
    const section = document.querySelector('[data-cart-section]');
    const action = window.Shopify?.actions?.updateCart;
    if (!section || !action?.isDefault()) return;

    action.configure({
      eventTarget: () => section,
      async handler(defaultHandler) {
        const result = await defaultHandler();
        if (!result?.userErrors?.length) await refreshCartSection(section);
        return result;
      }
    });
  }

  configureCart();
  document.addEventListener('DOMContentLoaded', configureCart, { once: true });
})();
