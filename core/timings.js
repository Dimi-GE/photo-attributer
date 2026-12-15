// How long each model (+ thinking level) took on your photos. Last 5 runs, kept in this browser.
window.PA = window.PA || {};
PA.timings = (() => {
  const KEY = "pa.timings";
  const load = () => { try { return JSON.parse(localStorage.getItem(KEY)) || {}; } catch { return {}; } };
  const id = (model, thinking) => `${model}|${thinking}`;
  return {
    add(model, thinking, secs) {
      const all = load(), k = id(model, thinking);
      all[k] = [...(all[k] || []), secs].slice(-5);
      try { localStorage.setItem(KEY, JSON.stringify(all)); } catch {}
    },
    // → average seconds, or null if never run
    avg(model, thinking) {
      const runs = load()[id(model, thinking)];
      return runs && runs.length ? Math.round(runs.reduce((a, b) => a + b, 0) / runs.length) : null;
    },
  };
})();
