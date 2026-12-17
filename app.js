// Registry: mounts each part into its slot and wires files → cards.
window.PA = window.PA || {};
PA.app = {
  // entries: [{ file, handle? }]; handle = the original file on disk, when the browser gives one
  async addFiles(entries) {
    const skipped = [];
    for (const { file, handle } of entries) {
      if (!/\.jpe?g$/i.test(file.name) && file.type !== "image/jpeg") { skipped.push(file.name); continue; }
      try {
        const bytes = await file.arrayBuffer();
        const found = PA.jpegMeta.read(bytes);
        const { img, url, width, height } = await PA.image.load(file);
        PA.store.add({
          file, handle: handle || null, name: file.name, bytes, img, url, width, height, found,
          context: "", title: found.title, description: found.description, keywords: [...found.keywords],
          state: "idle", error: "", exported: "", selected: false,
        });
      } catch (e) { skipped.push(`${file.name} (${e.message})`); }
    }
    PA.toolbar.say(skipped.length ? `Skipped: ${skipped.join(", ")}. Only JPEGs work.` : "", !!skipped.length);
  },
};

(() => {
  const parts = [
    [PA.settingsBar, "settings-bar"],
    [PA.toolbar, "toolbar"],
    [PA.promptDialog, "prompt-dialog"],
    [PA.settingsDialog, "settings-dialog"],
  ];
  for (const [part, slot] of parts) part.mount(document.getElementById(slot));

  const list = document.getElementById("cards");
  PA.store.on("added", c => list.appendChild(PA.card.create(c)));
  PA.store.on("changed", (c, what) => { if (what !== "edit") PA.card.update(c, what); });
  PA.store.on("removed", c => { PA.card.remove(c); URL.revokeObjectURL(c.url); });
})();
