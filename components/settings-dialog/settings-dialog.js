// Settings you rarely touch: limits and pacing. Opened from the gear button.
// Uses the shared dialog look (.pd) from prompt-dialog.css.
window.PA = window.PA || {};
PA.settingsDialog = {
  mount(root) {
    root.innerHTML = `
      <dialog class="pd sd" id="pa-sd">
        <h2>Settings</h2>
        <h3>Limits</h3>
        <p>A title or description over its limit is kept whole and flagged red on the card, so you can shorten it. Keywords past the max are dropped (the least relevant ones), and so are near-duplicates (plural/singular, walk/walking). The prompt only needs rough targets.</p>
        <div class="grid">
          <label>Title, characters <input id="pa-sd-limTitle" type="number" min="10" max="500"></label>
          <label>Description, characters <input id="pa-sd-limDesc" type="number" min="10" max="2000"></label>
          <label>Keywords, max <input id="pa-sd-limKw" type="number" min="1" max="100"></label>
        </div>
        <h3>Pacing</h3>
        <p>Minimum time between two requests, counted from when the previous one was sent. A slow answer goes straight on; a fast one waits out the rest. 0 = no wait.</p>
        <div class="grid">
          <label>Seconds between requests <input id="pa-sd-gap" type="number" min="0" max="600"></label>
        </div>
        <div class="row"><button id="pa-sd-reset">Reset to default</button>
          <span><button id="pa-sd-cancel">Cancel</button> <button class="primary" id="pa-sd-save">Save</button></span></div>
      </dialog>`;
    const $ = id => root.querySelector("#" + id);
    const dlg = $("pa-sd");
    const keys = ["limTitle", "limDesc", "limKw", "gap"];
    const field = k => $("pa-sd-" + k);
    PA.settingsDialog.open = () => { keys.forEach(k => field(k).value = PA.settings.get(k)); dlg.showModal(); };
    $("pa-sd-cancel").onclick = () => dlg.close();
    $("pa-sd-reset").onclick = () => keys.forEach(k => field(k).value = PA.settings.DEFAULTS[k]);
    $("pa-sd-save").onclick = () => {
      for (const k of keys) {
        const n = parseInt(field(k).value, 10);
        const ok = k === "gap" ? n >= 0 : n > 0;
        PA.settings.set(k, String(ok ? n : PA.settings.DEFAULTS[k]));
      }
      PA.store.cards.forEach(c => PA.store.emit("changed", c, "fields")); // refresh the counters
      dlg.close();
    };
  },
};
