// One request at a time: the next card goes out only when the previous one is filled.
// A failed card is skipped; 3 failures in a row stop the queue (something is broken, not bad luck).
window.PA = window.PA || {};
PA.queue = (() => {
  const STOP_AFTER = 3;
  const waiting = [];
  let running = false;
  let failsInRow = 0;
  let stopped = "";

  const info = () => PA.store.emit("queue", { running, waiting: waiting.length, stopped });

  function enqueue(ids) {
    stopped = "";
    for (const id of ids) {
      const c = PA.store.get(id);
      if (!c || c.state === "working" || waiting.includes(id)) continue;
      waiting.push(id);
      PA.store.update(id, { state: "queued", error: "" });
    }
    info();
    if (!running) work();
  }

  async function work() {
    running = true; failsInRow = 0; info();
    while (waiting.length) {
      const id = waiting.shift();
      const c = PA.store.get(id);
      if (!c) continue;
      const model = PA.settings.get("model"), thinking = PA.settings.get("thinking");
      const started = Date.now();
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
        failsInRow = 0;
        const secs = Math.round((Date.now() - started) / 1000);
        PA.timings.add(model, thinking, secs);
        PA.store.update(id, { ...out, state: "done", exported: "", run: { model, thinking, secs } }, "fields");
        PA.store.emit("timings");
      } catch (e) {
        failsInRow++;
        PA.store.update(id, { state: "failed", error: e.reason || e.message || "Unknown error." });
        if (failsInRow >= STOP_AFTER) {
          for (const w of waiting.splice(0)) PA.store.update(w, { state: "idle" });
          stopped = `Stopped after ${STOP_AFTER} failures in a row. Check the reasons on the cards.`;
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
