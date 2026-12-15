// Shared state: the list of cards, plus a tiny event bus.
// Events: "added" (card), "changed" (card, what), "removed" (card), "queue" (info).
window.PA = window.PA || {};
PA.store = (() => {
  const cards = [];
  const subs = {};
  let nextId = 1;
  const emit = (ev, ...args) => (subs[ev] || []).forEach(fn => fn(...args));
  return {
    cards,
    on(ev, fn) { (subs[ev] = subs[ev] || []).push(fn); },
    emit,
    get: id => cards.find(c => c.id === id),
    add(card) {
      card.id = nextId++;
      cards.push(card);
      emit("added", card);
      return card;
    },
    // what: "status" (state/error), "fields" (title/description/keywords replaced), "meta" (file info)
    update(id, patch, what = "status") {
      const c = cards.find(x => x.id === id);
      if (!c) return;
      Object.assign(c, patch);
      emit("changed", c, what);
    },
    remove(id) {
      const i = cards.findIndex(c => c.id === id);
      if (i < 0) return;
      const [c] = cards.splice(i, 1);
      emit("removed", c);
    },
  };
})();
