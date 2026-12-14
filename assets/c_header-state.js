(() => {
  const update = () => {
    document.querySelectorAll('store-header.header').forEach(header => {
      header.toggleAttribute('data-scrolled', window.scrollY > 20);
    });
  };
  window.addEventListener('scroll', update, { passive: true });
  document.addEventListener('shopify:section:load', update);
  update();
})();
