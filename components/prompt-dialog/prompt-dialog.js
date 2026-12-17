// Edit the base prompt used for every image. Per-image context is added to it.
window.PA = window.PA || {};
PA.promptDialog = {
  mount(root) {
    root.innerHTML = `
      <dialog class="pd" id="pa-pd">
        <h2>Base prompt</h2>
        <p>Sent with every image. The card's context box is added after it. Title, description and keywords come back as fields. Limits live in Settings (gear).</p>
        <textarea id="pa-pd-text" spellcheck="false"></textarea>
        <div class="row"><button id="pa-pd-reset">Reset to default</button>
          <span><button id="pa-pd-cancel">Cancel</button> <button class="primary" id="pa-pd-save">Save</button></span></div>
      </dialog>`;
    const $ = id => root.querySelector("#" + id);
    const dlg = $("pa-pd"), text = $("pa-pd-text");
    PA.promptDialog.open = () => { text.value = PA.settings.get("prompt"); dlg.showModal(); };
    $("pa-pd-cancel").onclick = () => dlg.close();
    $("pa-pd-reset").onclick = () => { text.value = PA.settings.DEFAULT_PROMPT; };
    $("pa-pd-save").onclick = () => { PA.settings.set("prompt", text.value.trim() || PA.settings.DEFAULT_PROMPT); dlg.close(); };
  },
};
