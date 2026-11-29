(() => {
  const drawerId = 'search-drawer';
  function updateResultsLink(input) {
    const link = input.closest('#search-drawer')?.querySelector('[data-search-results-link]');
    if (!link) return;
    const url = new URL(link.href);
    const query = input.value.trim();
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    link.href = url.href;
  }
  document.addEventListener('input', event => {
    if (event.target.matches('#search-drawer input[name="q"]')) updateResultsLink(event.target);
  });
  document.addEventListener('click', event => {
    const link = event.target.closest('[data-search-results-link]');
    if (!link) return;
    const input = link.closest('#search-drawer').querySelector('input[name="q"]');
    updateResultsLink(input);
    if (!input.value.trim()) {
      event.preventDefault();
      input.focus();
    }
  }, true);

  // Searchanise supplies Japanese result content but generates its live-region summary in English.
  if (document.documentElement.lang.split('-')[0] !== 'ja') return;
  const resultId = 'snize-instant-search-results';
  function translateSummary(box) {
    if (box.getAttribute('aria-label') === 'Instant Search Results') box.setAttribute('aria-label', '検索候補');
    const summary = box.querySelector('.snize-visually-hidden');
    const count = summary?.textContent.trim().match(/^(\d+) results?\b/i);
    if (count) summary.textContent = '検索候補は' + count[1] + '件です。';
  }
  let watched;
  const updates = new MutationObserver(() => { if (watched) translateSummary(watched); });
  function watchResults() {
    const box = document.getElementById(resultId);
    if (box === watched) return;
    updates.disconnect();
    watched = box;
    if (box) {
      translateSummary(box);
      updates.observe(box, { childList: true, subtree: true, characterData: true });
    }
  }
  if (document.getElementById(drawerId)) {
    new MutationObserver(watchResults).observe(document.body, { childList: true });
    watchResults();
  }
})();
