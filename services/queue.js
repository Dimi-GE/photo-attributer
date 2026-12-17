// One request at a time: the next card goes out only when the previous one is filled.
// A failed card goes to the back of the queue and is tried again later, up to 3 tries in total.
// After the 3rd failure it stays failed (reason + Retry); the queue never stops on its own.
// Pacing: at least N seconds (Settings → gap) between two sends, counted from the previous send.
window.PA = window.PA || {};
PA.queue = (() => {
  const MAX_TRIES = 3;
  const waiting = [];
  const tries = new Map(); // card id → failed tries in this run
  let running = false;
  let lastSent = 0;     // ms, when the previous request went out
  let nextAt = 0;       // ms, when the next one may go (0 = now)

  const info = () => PA.store.emit("queue", { running, waiting: waiting.length, nextAt });
  const sleep = ms => new Promise(r => setTimeout(r, ms));

  function enqueue(ids) {
    for (const id of ids) {
      const c = PA.store.get(id);
      if (!c || c.state === "working" || waiting.includes(id)) continue;
      tries.set(id, 0);
      waiting.push(id);
      PA.store.update(id, { state: "queued", error: "" });
    }
    info();
    if (!running) work();
  }

  async function work() {
    running = true; info();
    while (waiting.length) {
      const gap = (+PA.settings.get("gap") || 0) * 1000;
      const wait = lastSent + gap - Date.now();
      if (wait > 0) { nextAt = Date.now() + wait; info(); await sleep(wait); nextAt = 0; }
      const id = waiting.shift();
      const c = PA.store.get(id);
      if (!c) continue;
      const model = PA.settings.get("model"), thinking = PA.settings.get("thinking");
      const started = Date.now();
      lastSent = started;
      PA.store.update(id, { state: "working", error: "", started });
      info();
      try {
        const out = await PA.gemini.generate({
          key: PA.settings.get("key"),
          model, thinking,
          prompt: PA.settings.get("prompt"),
          context: c.context,
          imageB64: PA.image.forModel(c.img),
        });
        tries.delete(id);
        const secs = Math.round((Date.now() - started) / 1000);
        PA.timings.add(model, thinking, secs);
        PA.store.update(id, { ...out, moved: [], state: "done", exported: "", run: { model, thinking, secs } }, "fields");
        PA.store.emit("timings");
      } catch (e) {
        const n = (tries.get(id) || 0) + 1;
        const reason = e.reason || e.message || "Unknown error.";
        if (n < MAX_TRIES) {
          tries.set(id, n);
          waiting.push(id);
          PA.store.update(id, { state: "queued", error: `Try ${n} of ${MAX_TRIES} failed: ${reason} Trying again at the end of the queue.` });
        } else {
          tries.delete(id);
          PA.store.update(id, { state: "failed", error: `Failed ${MAX_TRIES} times. Last reason: ${reason}` });
        }
      }
      info();
    }
    running = false; info();
  }

  return {
    one: id => enqueue([id]),
    all: () => enqueue(PA.store.cards.filter(c => c.state !== "done" && c.state !== "working").map(c => c.id)),
    isRunning: () => running,
  };
})();
