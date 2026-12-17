// Drop zone, progress, Generate all, Export all.
window.PA = window.PA || {};
PA.toolbar = {
  mount(root) {
    root.innerHTML = `
      <section class="toolbar">
        <div class="drop" id="pa-drop" tabindex="0"><b>Drop JPEGs here</b> or click to pick · each image becomes its own card
          <input type="file" id="pa-file" accept=".jpg,.jpeg,image/jpeg" multiple hidden></div>
        <div class="queue" id="pa-progress"></div>
        <button class="primary" id="pa-genall" disabled>Generate all</button>
        <button id="pa-expall" disabled>Export all</button>
        <div class="notice" id="pa-notice"></div>
      </section>`;
    const $ = id => root.querySelector("#" + id);
    const drop = $("pa-drop"), input = $("pa-file"), notice = $("pa-notice");
    const say = (text, bad) => { notice.textContent = text; notice.className = "notice" + (bad ? " bad" : ""); };
    PA.toolbar.say = say;

    // With the browser's file access (Chrome, Edge, Brave) we keep a handle to each original file,
    // so Save writes back into it under its own name. Otherwise: plain file input.
    const pick = async () => {
      if (!window.showOpenFilePicker) return input.click();
      try {
        const handles = await window.showOpenFilePicker({ multiple: true, types: [{ description: "JPEG", accept: { "image/jpeg": [".jpg", ".jpeg"] } }] });
        PA.app.addFiles(await Promise.all(handles.map(async h => ({ file: await h.getFile(), handle: h }))));
      } catch (e) { if (e.name !== "AbortError") say(e.message, true); }
    };
    drop.onclick = pick;
    drop.onkeydown = e => { if (e.key === "Enter" || e.key === " ") pick(); };
    input.onchange = () => { PA.app.addFiles([...input.files].map(file => ({ file }))); input.value = ""; };
    // the whole page accepts drops, so a missed drop doesn't open the image in the browser
    const hasFiles = e => [...(e.dataTransfer && e.dataTransfer.types || [])].includes("Files");
    addEventListener("dragover", e => { if (!hasFiles(e)) return; e.preventDefault(); drop.classList.add("over"); });
    addEventListener("dragleave", e => { if (!e.relatedTarget) drop.classList.remove("over"); });
    addEventListener("drop", async e => {
      if (!hasFiles(e)) return;
      e.preventDefault(); drop.classList.remove("over");
      // handles must be requested right away, before any await
      const items = [...e.dataTransfer.items].filter(i => i.kind === "file");
      const files = items.map(i => i.getAsFile());
      const handles = items.map(i => (i.getAsFileSystemHandle ? i.getAsFileSystemHandle().catch(() => null) : null));
      const hs = await Promise.all(handles);
      PA.app.addFiles(files.map((file, n) => ({ file, handle: hs[n] && hs[n].kind === "file" ? hs[n] : null })));
    });

    $("pa-genall").onclick = () => PA.queue.all();
    $("pa-expall").onclick = async () => {
      // checked cards only; nothing checked = every card. Cards with nothing to write are skipped.
      const picked = PA.store.cards.filter(c => c.selected);
      const pool = picked.length ? picked : PA.store.cards;
      const ready = pool.filter(c => c.title.trim() || c.keywords.length);
      const empty = pool.length - ready.length;
      if (!ready.length) return say("Nothing to export yet: generate or fill in the fields first.", true);
      try {
        const { n, folder } = await PA.exporter.many(ready);
        ready.forEach(c => PA.store.update(c.id, { exported: "saved" }));
        say(`Saved ${n} file${n === 1 ? "" : "s"} with metadata to ${folder}.${empty ? ` Skipped ${empty} with empty fields.` : ""}`);
      } catch (e) { if (e.name !== "AbortError") say("Export failed: " + e.message, true); }
    };

    const refresh = q => {
      const cards = PA.store.cards, done = cards.filter(c => c.state === "done").length;
      $("pa-progress").innerHTML = cards.length
        ? `${done} / ${cards.length} done${q && q.running ? (q.nextAt ? ` · next request in ${Math.ceil((q.nextAt - Date.now()) / 1000)} s` : " · working") : ""}<div class="bar"><i style="width:${done / cards.length * 100}%"></i></div>` : "";
      $("pa-genall").disabled = !cards.some(c => c.state !== "done" && c.state !== "working");
      const picked = cards.filter(c => c.selected).length;
      $("pa-expall").textContent = picked ? `Export selected (${picked})` : "Export all";
      $("pa-expall").disabled = !(picked ? cards.filter(c => c.selected) : cards).some(c => c.title.trim() || c.keywords.length);
    };
    ["added", "changed", "removed"].forEach(ev => PA.store.on(ev, () => refresh()));
    PA.store.on("queue", refresh);
  },
};
