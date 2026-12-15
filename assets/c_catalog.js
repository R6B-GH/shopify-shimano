class CatalogGridSwitch extends HTMLElement {
  connectedCallback() {
    const mode = document.documentElement.dataset.catalogGrid || 'standard';
    this.select(mode);
    this.onclick = (event) => {
      const button = event.target.closest('[data-grid-mode]');
      if (button) this.select(button.dataset.gridMode);
    };
  }

  select(mode) {
    document.documentElement.dataset.catalogGrid = mode;
    for (const button of this.querySelectorAll('[data-grid-mode]')) {
      button.setAttribute('aria-pressed', String(button.dataset.gridMode === mode));
    }
  }
}

if (!customElements.get('catalog-grid-switch')) {
  customElements.define('catalog-grid-switch', CatalogGridSwitch);
}

if (document.body.dataset.pageType === 'product' && document.documentElement.lang.startsWith('ja')) {
  const modal = '.jdgm-write-review-modal';
  const japaneseLabels = {
    'Close review form': 'レビュー投稿を閉じる',
    'Review form pages': 'レビュー投稿フォーム',
    'Rating': '評価',
    'Privacy and Terms': 'プライバシーと利用規約',
    'Review form navigation': 'レビュー投稿の操作',
    'Previous step': '戻る',
    'Next step': '次へ',
    'Submit review': 'レビューを送信'
  };

  function translateReviewLabels(root) {
    const elements = [...root.querySelectorAll('[aria-label]')];
    if (root.hasAttribute('aria-label')) elements.push(root);
    for (const element of elements) {
      const label = element.getAttribute('aria-label');
      const stars = /^([1-5]) stars?$/.exec(label);
      const navigationText = label === 'Next step' && element.textContent.trim();
      const translation = navigationText || (stars ? '星' + stars[1] + 'つ' : japaneseLabels[label]);
      if (translation) element.setAttribute('aria-label', translation);
    }
  }

  document.querySelectorAll(modal).forEach(translateReviewLabels);
  new MutationObserver(records => {
    for (const record of records) {
      for (const node of record.addedNodes) {
        if (!(node instanceof Element)) continue;
        if (node.closest(modal)) translateReviewLabels(node);
        else node.querySelectorAll(modal).forEach(translateReviewLabels);
      }
    }
  }).observe(document.body, {childList: true, subtree: true});
}

if (document.body.dataset.pageType === 'product' && document.documentElement.lang.startsWith('ja')) {
  const WIDGET = '.jdgm-review-widget';
  const DATE_PATTERN = /^(\d{2})\/(\d{2})\/(\d{4})$/;
  const FILLED_STAR = '\ue000';
  const EMPTY_STAR = '\ue001';

  // アプリが差し替える元の名前と日付を残し、表示用の行を組み直す。
  function formatReviewer(name) {
    const reviewer = name.closest('.jm-reviewer-info, .jdgm-rev__header');
    if (!reviewer) return;
    const label = name.textContent.trim();
    const date = [...reviewer.querySelectorAll('time, .jm-text, .jdgm-rev__timestamp')].find(element =>
      element !== name && (DATE_PATTERN.test(element.textContent.trim()) || /^\d{4}\.\d{2}\.\d{2}$/.test(element.textContent.trim()))
    );
    const previous = reviewer.querySelector('[data-review-date]');
    if (previous && previous !== date) delete previous.dataset.reviewDate;
    if (!date || !label) {
      delete name.dataset.reviewAuthor;
      if (date) delete date.dataset.reviewDate;
      return;
    }
    const displayName = label.endsWith('さん') ? label : label + 'さん';
    const displayDate = date.textContent.trim().replace(DATE_PATTERN, '$3.$1.$2');
    name.dataset.reviewAuthor = displayName + ' / ' + displayDate;
    date.dataset.reviewDate = '';
  }

  // JudgemeStar の文字を優先し、判別できない場合だけ評価値を使う。
  function markEmptyStars(rating) {
    const value = rating.dataset.rating || rating.getAttribute('aria-label') || '';
    const score = value.match(/5(?:つ星)?(?:のうち|中)\s*([0-5])/)?.[1] || value.match(/^[^\d]*([0-5])(?:\D|$)/)?.[1];
    const stars = rating.querySelectorAll('.jm-star-rating__font-icon');
    stars.forEach((star, index) => {
      const glyph = star.textContent.trim();
      const fallbackEmpty = score === undefined ? glyph === '☆' : index >= Number(score);
      const empty = glyph === EMPTY_STAR || (glyph !== FILLED_STAR && fallbackEmpty);
      star.toggleAttribute('data-review-empty-star', empty);
    });
  }

  // 平均点と件数が同じクラスなので、件数の文言がある要素だけを対象にする。
  function formatReviews(widget) {
    const title = widget.querySelector('.jm-review-widget-minimal-header__title');
    if (title?.textContent.trim() === 'カスタマーレビュー') title.textContent = 'お客様のレビュー';
    widget.querySelectorAll('.jm-reviewer-info__name, .jdgm-rev__author').forEach(formatReviewer);
    widget.querySelectorAll('.jm-review-item .jm-star-rating').forEach(markEmptyStars);
    widget.querySelectorAll('.jm-histogram-row').forEach(row => {
      const percentage = row.getAttribute('aria-label')?.match(/^\d+%/);
      const frequency = row.querySelector('.jm-histogram-row__frequency');
      if (frequency && percentage) frequency.dataset.reviewPercentage = percentage[0];
    });
    widget.querySelectorAll('.jm-average-rating-display__review-count, .jdgm-rev-widg__summary-text').forEach(count => {
      const value = count.textContent.match(/[\d,]+/);
      if (value) count.dataset.reviewCountText = value[0] + '件のレビュー';
    });
    widget.querySelectorAll('.jm-average-rating-display .jm-text:not([data-review-count-text])').forEach(count => {
      const text = count.textContent.trim();
      const value = text.match(/([\d,]+)\s*(?:件の)?レビュー/);
      if (!value) return;
      const label = value[1] + '件のレビュー';
      if (count.childElementCount === 0 && text !== label) count.textContent = label;
    });
  }

  // アプリブロック全体が挿入された場合は子孫のウィジェットも探す。
  function collectWidgets(nodes, widgets) {
    for (const node of nodes) {
      if (!(node instanceof Element)) continue;
      if (node.matches(WIDGET)) widgets.add(node);
      node.querySelectorAll(WIDGET).forEach(element => widgets.add(element));
    }
  }

  // 初回の遅延挿入と、商品切り替えによるウィジェットごとの再描画を拾う。
  const main = document.getElementById('main');
  const observer = new MutationObserver(records => {
    const widgets = new Set();
    for (const record of records) {
      const target = record.target.nodeType === Node.TEXT_NODE ? record.target.parentElement : record.target;
      const widget = target?.closest(WIDGET);
      if (widget) widgets.add(widget);
      else collectWidgets(record.addedNodes, widgets);
    }
    widgets.forEach(formatReviews);
  });
  if (main) {
    observer.observe(main, { childList: true, characterData: true, subtree: true });
    main.querySelectorAll(WIDGET).forEach(formatReviews);
  }
}
