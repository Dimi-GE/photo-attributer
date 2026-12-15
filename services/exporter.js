// Writes the metadata into the JPEG and saves it, keeping the file name.
// Card opened with a file handle (Chrome, Edge, Brave): saved back into the original file.
//   The browser asks once for permission to edit it.
// No handle: Chrome-type browsers ask where to save; others put it in Downloads.
window.PA = window.PA || {};
PA.exporter = (() => {
  function bytesFor(card) {
    const out = PA.jpegMeta.write(card.bytes, card);
    const check = PA.jpegMeta.read(out.buffer); // read it back to be sure it landed
    if (check.title !== card.title.trim() || check.keywords.length !== card.keywords.filter(k => k.trim()).length)
      throw new Error("Written metadata didn't read back the same.");
    return out;
  }

  function download(name, bytes) {
    const url = URL.createObjectURL(new Blob([bytes], { type: "image/jpeg" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  }

  async function writeTo(handle, bytes) {
    const w = await handle.createWritable();
    await w.write(bytes); await w.close();
  }

  async function canWrite(handle) {
    const opts = { mode: "readwrite" };
    if ((await handle.queryPermission(opts)) === "granted") return true;
    return (await handle.requestPermission(opts)) === "granted";
  }

  // after a save, the card's bytes are the new file, so saving again starts from it
  const keep = (card, bytes) => { card.bytes = bytes.buffer; };

  async function one(card) {
    const bytes = bytesFor(card);
    if (card.handle) {
      if (!(await canWrite(card.handle))) throw new Error("No permission to edit the original file.");
      await writeTo(card.handle, bytes);
      keep(card, bytes);
      return card.handle.name;
    }
    if (window.showSaveFilePicker) {
      const h = await window.showSaveFilePicker({ suggestedName: card.name, types: [{ description: "JPEG", accept: { "image/jpeg": [".jpg", ".jpeg"] } }] });
      await writeTo(h, bytes);
      return h.name;
    }
    download(card.name, bytes);
    return card.name;
  }

  // → { n, folder }. One folder prompt for the whole export: files keep their exact names
  // (pick the photos' own folder to update them in place).
  // The picker opens in the last export folder (remembered between visits), else the first photo's folder.
  async function many(cards) {
    if (!cards.length) return { n: 0 };
    if (window.showDirectoryPicker) {
      const last = await PA.handleStore.get("lastExportDir");
      const first = cards.find(c => c.handle);
      const startIn = last || (first && first.handle);
      let dir;
      try { dir = await window.showDirectoryPicker({ mode: "readwrite", ...(startIn ? { startIn } : {}) }); }
      catch (e) {
        if (e.name === "AbortError" || !startIn) throw e;
        dir = await window.showDirectoryPicker({ mode: "readwrite" }); // remembered folder gone: open the default
      }
      await PA.handleStore.set("lastExportDir", dir);
      for (const c of cards) {
        const bytes = bytesFor(c);
        await writeTo(await dir.getFileHandle(c.name, { create: true }), bytes);
        keep(c, bytes);
      }
      return { n: cards.length, folder: dir.name };
    }
    for (const c of cards) download(c.name, bytesFor(c));
    return { n: cards.length, folder: "Downloads" };
  }

  return { one, many, bytesFor };
})();
