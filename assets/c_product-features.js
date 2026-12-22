(() => {
  const ELEMENT_NAME = 'c-product-features';
  if (customElements.get(ELEMENT_NAME)) return;

  // 商品ごとの特徴カードとテクノロジーの切り替えを管理する。
  class CProductFeatures extends HTMLElement {
    connectedCallback() {
      this.controller = new AbortController();
      this.setupCards(this.controller.signal);
      this.setupTabs(this.controller.signal);
    }

    disconnectedCallback() {
      this.controller.abort();
      this.observer?.disconnect();
    }

    // カードの実際の間隔で送り、スクロール端と画面幅に合わせてボタンを更新する。
    setupCards(signal) {
      const track = this.querySelector('.c_product-features__track');
      const previous = this.querySelector('[data-previous]');
      const next = this.querySelector('[data-next]');
      if (!previous || !next || !track || track.children.length < 2) return;

      const updateButtons = () => {
        previous.disabled = track.scrollLeft <= 1;
        next.disabled = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
      };

      const move = (direction) => {
        const step = track.children[1].offsetLeft - track.children[0].offsetLeft;
        if (step <= 0) return;
        const left = track.scrollLeft;
        const fractionalIndex = left / step;
        const nearestIndex = Math.round(fractionalIndex);
        const position = Math.abs(left - nearestIndex * step) <= 1 ? nearestIndex : fractionalIndex;
        const index = direction > 0 ? Math.floor(position) + 1 : Math.ceil(position) - 1;
        const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        track.scrollTo({ left: index * step, behavior: reducedMotion ? 'instant' : 'smooth' });
      };

      previous.addEventListener('click', () => move(-1), { signal });
      next.addEventListener('click', () => move(1), { signal });
      track.addEventListener('scroll', updateButtons, { signal, passive: true });
      this.observer = new ResizeObserver(updateButtons);
      this.observer.observe(track);
      this.observer.observe(track.firstElementChild);
      updateButtons();
    }

    // 横方向の矢印キーは先頭と末尾を循環する。
    setupTabs(signal) {
      const tabs = Array.from(this.querySelectorAll('[role="tab"]'));
      const panels = this.querySelectorAll('[role="tabpanel"]');
      if (tabs.length < 2) return;

      const select = (index) => {
        tabs.forEach((tab, position) => {
          const active = index === position;
          tab.setAttribute('aria-selected', String(active));
          tab.tabIndex = active ? 0 : -1;
          panels[position].hidden = !active;
        });
      };

      tabs.forEach((tab, index) => {
        tab.addEventListener('click', () => select(index), { signal });
        tab.addEventListener('keydown', (event) => {
          let target;
          if (event.key === 'ArrowRight') target = (index + 1) % tabs.length;
          if (event.key === 'ArrowLeft') target = (index + tabs.length - 1) % tabs.length;
          if (event.key === 'Home') target = 0;
          if (event.key === 'End') target = tabs.length - 1;
          if (target === undefined) return;
          event.preventDefault();
          select(target);
          tabs[target].focus();
        }, { signal });
      });
    }
  }

  customElements.define(ELEMENT_NAME, CProductFeatures);
})();
