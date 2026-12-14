(() => {
  if (customElements.get('c-review-list')) return;

  const text = (root, selector) => root.querySelector(selector)?.textContent.replace(/\s+/g, ' ').trim() || '';

  const readJSON = (template) => {
    try {
      return JSON.parse(template?.content.textContent);
    } catch {
      return null;
    }
  };

  const readHTML = (value) => {
    const template = document.createElement('template');
    template.innerHTML = value || '';
    return template.content;
  };

  const productHandle = (url) => url?.match(/\/products\/([^/?#]+)/)?.[1];

  const formatDate = (value) => {
    const iso = value.match(/^(\d{4})-(\d{2})-(\d{2})/);
    if (iso) return `${iso[1]}.${iso[2]}.${iso[3]}`;
    const legacy = value.match(/(\d{1,2})\/(\d{1,2})\/(\d{4})/);
    return legacy ? `${legacy[3]}.${legacy[1].padStart(2, '0')}.${legacy[2].padStart(2, '0')}` : value;
  };

  function* productReviews(source) {
    const product = {
      title: source.dataset.productTitle,
      url: source.dataset.productUrl,
      image: source.dataset.productImage
    };
    const data = readJSON(source.content.querySelector('[data-product-review-json]'));
    const reviews = data?.reviews?.length ? data.reviews : [
      ...(data?.primary_language_reviews || []),
      ...(data?.other_language_reviews || [])
    ];

    if (reviews.length) {
      for (const review of reviews) {
        if (review.is_for_product_from_group || review.is_for_product_from_bundle) continue;
        const reviewHandle = productHandle(review.product_url);
        if (reviewHandle && reviewHandle !== productHandle(product.url)) continue;
        yield {
          id: review.uuid || review.id,
          rating: Number(review.rating),
          title: review.title,
          body: review.body,
          author: review.reviewer_name,
          date: review.date || review.created_at,
          product
        };
      }
      return;
    }

    const legacy = source.content.querySelector('[data-product-review-html]');
    if (!legacy) return;
    for (const item of readHTML(legacy.content.textContent).querySelectorAll('.jdgm-rev')) {
      const productURL = item.querySelector('a.jdgm-rev__prod-link')?.getAttribute('href');
      if (productHandle(productURL) && productHandle(productURL) !== productHandle(product.url)) continue;
      const rating = item.querySelector('.jdgm-rev__rating');
      const timestamp = item.querySelector('.jdgm-rev__timestamp');
      yield {
        id: item.dataset.reviewId,
        rating: Number(rating?.dataset.score || rating?.querySelectorAll('.jdgm--on').length),
        title: text(item, '.jdgm-rev__title'),
        body: text(item, '.jdgm-rev__body'),
        author: text(item, '.jdgm-rev__author'),
        date: timestamp?.dataset.content || text(item, '.jdgm-rev__timestamp'),
        product
      };
    }
  }

  function* featuredReviews(element) {
    const source = element.querySelector('[data-review-source]');
    if (!source) return;
    const products = readJSON(element.querySelector('[data-review-products]')) || [];
    const root = window.Shopify?.routes?.root || '/';

    for (const item of source.content.querySelectorAll('.jdgm-carousel-item')) {
      const productLink = item.querySelector('.jdgm-carousel-item__product a[href], a.jdgm-carousel-item__product');
      const productImage = item.querySelector('.jdgm-carousel-item__product-image');
      const productTitle = text(item, '.jdgm-carousel-item__product-title') || productImage?.getAttribute('alt') || '';
      const productId = item.dataset.productId || productLink?.dataset.productId || productImage?.dataset.productId;
      const link = productLink?.getAttribute('href')?.split('?')[0];
      const handle = productHandle(link);
      const matches = products.filter((product) => {
        if (productId) return product.id === productId;
        if (handle) return productHandle(product.url) === handle;
        return product.title === productTitle;
      });
      const product = matches.length === 1 ? matches[0] : null;
      if (element.dataset.excludeProducts === 'true' && (!product || product.excluded)) continue;

      let image = productImage?.getAttribute('data-src') || productImage?.getAttribute('src');
      if (image) {
        const url = new URL(image, window.location.origin);
        url.pathname = url.pathname.replace(/_\d+x\d*(?=\.[a-z]+$)/i, '');
        url.searchParams.set('width', '240');
        image = url.toString();
      }

      yield {
        rating: item.querySelectorAll('.jdgm-carousel-item__review-rating .jdgm--on').length,
        title: text(item, '.jdgm-carousel-item__review-title'),
        body: text(item, '.jdgm-carousel-item__review-body'),
        author: text(item, '.jdgm-carousel-item__reviewer-name'),
        date: text(item, '.jdgm-carousel-item__timestamp'),
        product: {
          title: product?.title || productTitle,
          url: product?.url || link || (productTitle ? `${root}search?type=product&q=${encodeURIComponent(productTitle)}` : ''),
          image
        }
      };
    }
  }

  class CReviewList extends HTMLElement {
    connectedCallback() {
      const list = this.querySelector('[data-review-list]');
      const template = this.querySelector('[data-review-card]');
      if (!list || !template) return;

      this.controller = new AbortController();
      list.replaceChildren();
      this.renderReviews(list, template, this.controller.signal);
    }

    disconnectedCallback() {
      this.controller?.abort();
      this.mobile?.removeEventListener('change', this.updateCarousel);
      this.carousel?.destroy(true);
      if (this.carouselShell) {
        this.carouselShell.replaceWith(this.carouselList);
        this.carouselList.classList.remove('splide__list');
        this.carouselList.querySelectorAll('.splide__slide').forEach(slide => slide.classList.remove('splide__slide'));
        this.carouselShell = null;
      }
      this.carousel = null;
    }

    async renderReviews(list, template, signal) {
      const limit = Number(this.dataset.limit) || 3;
      const seen = new Set();
      const append = (reviews) => {
        for (const review of reviews) {
          if (list.childElementCount >= limit) break;
          if (review.rating < 1 || review.rating > 5 || !Number.isFinite(review.rating)) continue;
          if (review.id && seen.has(String(review.id))) continue;
          if (review.id) seen.add(String(review.id));
          list.appendChild(this.createCard(template, review));
        }
      };

      if (this.dataset.reviewBlock) {
        let page = this.querySelector('[data-review-page]');
        let previousPage = 0;
        while (page && !signal.aborted) {
          for (const source of page.querySelectorAll('[data-product-review-source]')) {
            append(productReviews(source));
            if (list.childElementCount >= limit) break;
          }
          list.hidden = list.childElementCount === 0;

          const next = Number(page.querySelector('[data-review-next]')?.dataset.reviewNext);
          if (list.childElementCount >= limit || !next || next <= previousPage) break;
          previousPage = next;
          page = await this.fetchPage(next, signal);
        }

        const empty = this.querySelector('[data-review-empty]');
        if (empty && !signal.aborted) empty.hidden = list.childElementCount > 0;
      } else {
        append(featuredReviews(this));
        list.hidden = list.childElementCount === 0;
      }
      if (!signal.aborted && list.childElementCount > 1 && window.Splide) this.enableCarousel(list);
    }

    enableCarousel(list) {
      this.mobile = window.matchMedia('(max-width: 740px)');
      this.carouselList = list;
      this.updateCarousel = () => {
        if (!this.mobile.matches && this.carouselShell) {
          this.carousel.destroy(true);
          this.carouselShell.replaceWith(list);
          list.classList.remove('splide__list');
          list.querySelectorAll('.splide__slide').forEach(slide => slide.classList.remove('splide__slide'));
          this.carousel = null;
          this.carouselShell = null;
        }
        if (!this.mobile.matches || this.carouselShell) return;
        const carousel = document.createElement('div');
        const track = document.createElement('div');
        carousel.className = 'splide c_review-list__carousel';
        carousel.setAttribute('aria-label', this.closest('.c_review-list')?.querySelector('h2')?.textContent.trim() || 'Reviews');
        track.className = 'splide__track';
        list.classList.add('splide__list');
        list.querySelectorAll('.c_review-list__item').forEach(slide => slide.classList.add('splide__slide'));
        list.replaceWith(carousel);
        carousel.appendChild(track).appendChild(list);
        this.carouselShell = carousel;
        this.carousel = new window.Splide(carousel, {
          type: 'loop', focus: 'center', gap: 10, fixedWidth: 'min(300px, 82vw)', arrows: false, pagination: false
        });
        this.carousel.mount();
      };
      this.mobile.addEventListener('change', this.updateCarousel);
      this.updateCarousel();
    }

    async fetchPage(page, signal) {
      const url = new URL(window.location.href);
      url.searchParams.delete('sections');
      url.searchParams.set('section_id', this.dataset.sectionId);
      url.searchParams.set('page', page);
      try {
        const response = await fetch(url, { signal });
        if (!response.ok) return null;
        const html = readHTML(await response.text());
        const blocks = html.querySelectorAll('[data-review-block]');
        const block = Array.from(blocks).find((candidate) => candidate.dataset.reviewBlock === this.dataset.reviewBlock);
        return block?.querySelector('[data-review-page]');
      } catch {
        return null;
      }
    }

    createCard(template, review) {
      const card = template.content.cloneNode(true);
      const stars = card.querySelector('[data-review-stars]');
      stars.setAttribute('aria-label', this.dataset.ratingLabel.replace('[rating]', review.rating));
      for (let i = 1; i <= 5; i += 1) {
        const star = document.createElement('span');
        star.className = `c_review-list__star${i <= review.rating ? ' is-filled' : ''}`;
        star.setAttribute('aria-hidden', 'true');
        stars.appendChild(star);
      }

      const title = card.querySelector('[data-review-title]');
      if (review.title) title.textContent = review.title;
      else title.remove();

      card.querySelector('[data-review-body]').textContent = review.body || '';
      card.querySelector('[data-review-meta]').textContent = [review.author, formatDate(review.date || '')].filter(Boolean).join(' / ');

      const product = card.querySelector('[data-review-product]');
      if (this.dataset.showProduct === 'true' && review.product.url) {
        product.setAttribute('href', review.product.url);
        card.querySelector('[data-review-product-title]').textContent = review.product.title;
        const image = card.querySelector('[data-review-product-image]');
        if (review.product.image) image.setAttribute('src', review.product.image);
        else image.parentElement.remove();
      } else {
        product.remove();
      }

      return card;
    }
  }

  customElements.define('c-review-list', CReviewList);
})();
