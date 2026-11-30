/**
 * storage.js – localStorage wrapper for DealScribe
 */
const Storage = (() => {
  const KEY = 'dealscribe_deals';

  function getAll() {
    try {
      return JSON.parse(localStorage.getItem(KEY)) || [];
    } catch {
      return [];
    }
  }

  function save(deals) {
    localStorage.setItem(KEY, JSON.stringify(deals));
  }

  function getDeal(id) {
    return getAll().find(d => d.id === id) || null;
  }

  function saveDeal(deal) {
    const deals = getAll();
    const idx = deals.findIndex(d => d.id === deal.id);
    if (idx >= 0) {
      deals[idx] = deal;
    } else {
      deals.unshift(deal);
    }
    save(deals);
  }

  function deleteDeal(id) {
    const deals = getAll().filter(d => d.id !== id);
    save(deals);
  }

  function createId() {
    return 'deal_' + Date.now() + '_' + Math.random().toString(36).slice(2, 7);
  }

  return { getAll, getDeal, saveDeal, deleteDeal, createId };
})();
