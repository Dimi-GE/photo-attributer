// Edit the base prompt used for every image. Per-image context is added to it.
window.PA = window.PA || {};
PA.promptDialog = {
  mount(root) {
    root.innerHTML = `
      <dialog class="pd" id="pa-pd">
        <h2>Prompt &amp; limits</h2>
        <p>Sent with every image. The card's context box is added after it. Title, description and keywords come back as fields.</p>
        <textarea id="pa-pd-text" spellcheck="false"></textarea>
        <h3>Limits</h3>
        <p>A title or description over its limit is kept whole and flagged red on the card, so you can shorten it. Keywords past the max are dropped (the least relevant ones), and so are near-duplicates (plural/singular, walk/walking). The prompt only needs rough targets.</p>
        <div class="lims">
          <label>Title, characters <input id="pa-pd-lt" type="number" min="10" max="500"></label>
          <label>Description, characters <input id="pa-pd-ld" type="number" min="10" max="2000"></label>
          <label>Keywords, max <input id="pa-pd-lk" type="number" min="1" max="100"></label>
        </div>
        <div class="row"><button id="pa-pd-reset">Reset to default</button>
          <span><button id="pa-pd-cancel">Cancel</button> <button class="primary" id="pa-pd-save">Save</button></span></div>
      </dialog>`;
    const $ = id => root.querySelector("#" + id);
    const dlg = $("pa-pd"), text = $("pa-pd-text");
    const lims = { "pa-pd-lt": "limTitle", "pa-pd-ld": "limDesc", "pa-pd-lk": "limKw" };
    PA.promptDialog.open = () => {
      text.value = PA.settings.get("prompt");
      for (const [id, k] of Object.entries(lims)) $(id).value = PA.settings.get(k);
      dlg.showModal();
    };
    $("pa-pd-cancel").onclick = () => dlg.close();
    $("pa-pd-reset").onclick = () => {
      text.value = PA.settings.DEFAULT_PROMPT;
      for (const [id, k] of Object.entries(lims)) $(id).value = PA.settings.DEFAULTS[k];
    };
    $("pa-pd-save").onclick = () => {
      PA.settings.set("prompt", text.value.trim() || PA.settings.DEFAULT_PROMPT);
      for (const [id, k] of Object.entries(lims)) {
        const n = parseInt($(id).value, 10);
        PA.settings.set(k, String(n > 0 ? n : PA.settings.DEFAULTS[k]));
      }
      PA.store.cards.forEach(c => PA.store.emit("changed", c, "fields")); // refresh the counters
      dlg.close();
    };
  },
};
