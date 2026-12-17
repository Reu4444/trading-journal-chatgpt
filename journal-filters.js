// Loaded after the original journal. Keep the same date, search and tagging logic.
(() => {
  const split = document.getElementById('splitFills');
  let lots;
  cleanTrades = function (rows) {
    lots = (rows || []).filter(t => t.close_date &&
      ['STK','FUT'].includes(String(t.asset_class || '').toUpperCase()) && !isFxTrade(t));
    return split.checked ? lots : aggregateSplitTrades(lots);
  };
  split.addEventListener('change', () => {
    if (!lots) return;
    trades = split.checked ? lots : aggregateSplitTrades(lots);
    applyDateFilter();
    document.getElementById('searchInput').dispatchEvent(new Event('input'));
  });
  // The original fetch may have completed while this script was loading.
  if (trades.length) {
    trades = cleanTrades(trades);
    filteredTrades = trades;
    loadTrades().catch(() => applyDateFilter());
  }
})();
