// One card per image. Built once, then patched, so typing never loses focus.
window.PA = window.PA || {};
PA.card = (() => {
  const L = () => PA.gemini.limits();
  const label = { idle: "Ready", queued: "Queued", working: "Generating…", done: "Done", failed: "Failed" };
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const els = new Map();
  const parts = c => els.get(c.id);

  function create(c) {
    const el = document.createElement("article");
    el.className = "panel card";
    el.innerHTML = `
      <div class="left">
        <label class="pick"><input type="checkbox" class="f-pick"> Select for export</label>
        <img class="thumb" alt="" src="${c.url}">
        <div><div class="fname">${esc(c.name)}</div><div class="meta">${c.width}×${c.height} · ${(c.file.size / 1048576).toFixed(1)} MB</div></div>
        <div class="status"><span class="dot"></span><span class="st"></span></div>
        <div class="run"></div>
        <div class="found"></div>
        <button class="remove" title="Remove this card">Remove</button>
      </div>
      <div class="right">
        <div class="body">
          <div class="ctx"><label class="lab">Context for this image · optional</label>
            <textarea class="f-ctx" placeholder="What should the model focus on?"></textarea></div>
          <div class="err" hidden><span class="err-text"></span><button class="retry">Retry</button></div>
          <div class="fields" style="display:grid;gap:12px">
            <div><label class="lab">Title <span class="count c-title"></span></label><input class="f-title"></div>
            <div><label class="lab">Description <span class="count c-desc"></span></label><textarea class="f-desc"></textarea></div>
            <div><label class="lab">Keywords <span class="count c-kw"></span></label>
              <div class="chips"><input class="f-kw" placeholder="add… (Enter or comma)"></div></div>
          </div>
        </div>
        <div class="foot"><button class="gen">Generate</button><span class="saved"></span><button class="exp">Export JPEG</button></div>
      </div>`;
    const q = s => el.querySelector(s);
    const parts = { el, q };
    els.set(c.id, parts);

    q(".f-ctx").oninput = e => { c.context = e.target.value; };
    q(".f-pick").onchange = e => { c.selected = e.target.checked; el.classList.toggle("picked", c.selected); PA.store.emit("changed", c, "edit"); };
    q(".f-title").oninput = e => { c.title = e.target.value; counts(c); touched(c); };
    q(".f-desc").oninput = e => { c.description = e.target.value; counts(c); touched(c); };
    const kw = q(".f-kw");
    const addKw = text => {
      const have = new Set(c.keywords.map(k => k.toLowerCase()));
      text.split(",").map(s => s.trim()).filter(Boolean).forEach(k => { if (!have.has(k.toLowerCase())) { c.keywords.push(k); have.add(k.toLowerCase()); } });
      chips(c); touched(c);
    };
    kw.onkeydown = e => {
      if ((e.key === "Enter" || e.key === ",") && kw.value.trim()) { e.preventDefault(); addKw(kw.value); kw.value = ""; }
      if (e.key === "Backspace" && !kw.value && c.keywords.length) { c.keywords.pop(); chips(c); touched(c); }
    };
    kw.onpaste = e => { const t = e.clipboardData.getData("text"); if (t.includes(",")) { e.preventDefault(); addKw(t); } };
    q(".chips").onclick = e => {
      const b = e.target.closest("button[data-k]");
      if (b) { c.keywords.splice(+b.dataset.k, 1); chips(c); touched(c); } else kw.focus();
    };
    // Drag a keyword chip to change its place (the order is the relevance order sent to the stock sites).
    const box = q(".chips");
    let from = -1;
    const clearMarks = () => box.querySelectorAll(".chip.before, .chip.after").forEach(n => n.classList.remove("before", "after"));
    const target = e => {
      const chip = e.target.closest(".chip");
      if (!chip) return { i: c.keywords.length, chip: null };          // empty space → to the end
      const r = chip.getBoundingClientRect(), after = e.clientX > r.left + r.width / 2;
      return { i: +chip.dataset.i + (after ? 1 : 0), chip, after };
    };
    box.addEventListener("dragstart", e => {
      const chip = e.target.closest(".chip"); if (!chip) return;
      from = +chip.dataset.i; chip.classList.add("dragging");
      e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", c.keywords[from]);
    });
    box.addEventListener("dragover", e => {
      if (from < 0) return;
      e.preventDefault(); e.stopPropagation();
      clearMarks(); const t = target(e); if (t.chip) t.chip.classList.add(t.after ? "after" : "before");
    });
    box.addEventListener("drop", e => {
      if (from < 0) return;
      e.preventDefault(); e.stopPropagation(); clearMarks();
      let to = target(e).i;
      if (to > from) to--;                                               // removing the dragged one shifts the rest left
      if (to !== from) {
        const [k] = c.keywords.splice(from, 1); c.keywords.splice(to, 0, k);
        c.moved = [...new Set([...(c.moved || []), k])];               // amber until the next generate
        chips(c); touched(c);
      }
      from = -1;
    });
    box.addEventListener("dragend", () => { from = -1; clearMarks(); box.querySelectorAll(".dragging").forEach(n => n.classList.remove("dragging")); });

    q(".gen").onclick = () => PA.queue.one(c.id);
    q(".retry").onclick = () => PA.queue.one(c.id);
    q(".remove").onclick = () => PA.store.remove(c.id);
    q(".exp").onclick = async () => {
      try { const name = await PA.exporter.one(c); PA.store.update(c.id, { exported: (c.handle ? "saved into " : "saved as ") + name }); }
      catch (e) { if (e.name !== "AbortError") PA.toolbar.say("Export failed: " + e.message, true); }
    };

    fields(c); status(c);
    return el;
  }

  function touched(c) { c.exported = ""; status(c); PA.store.emit("changed", c, "edit"); }

  function counts(c) {
    const { q } = els.get(c.id);
    const set = (sel, n, max, unit = "", field) => {
      const s = q(sel), over = n > max;
      s.textContent = `${n} / ${max}${unit}${over ? " · too long, shorten it" : ""}`;
      s.classList.toggle("over", over);
      if (field) q(field).classList.toggle("over", over);
    };
    set(".c-title", c.title.length, L().title, "", ".f-title");
    set(".c-desc", c.description.length, L().description, "", ".f-desc");
    set(".c-kw", c.keywords.length, L().keywords, " kw");
  }

  function chips(c) {
    const { q } = els.get(c.id);
    const box = q(".chips"), input = q(".f-kw");
    box.querySelectorAll(".chip").forEach(n => n.remove());
    input.insertAdjacentHTML("beforebegin", c.keywords.map((k, i) =>
      `<span class="chip${c.moved && c.moved.includes(k) ? " moved" : ""}" draggable="true" data-i="${i}">${esc(k)}<button data-k="${i}" title="Remove">×</button></span>`).join(""));
    counts(c);
  }

  function fields(c) {
    const { q } = els.get(c.id);
    q(".f-ctx").value = c.context;
    q(".f-title").value = c.title;
    q(".f-desc").value = c.description;
    chips(c);
  }

  function status(c) {
    const { el, q } = els.get(c.id);
    el.className = "panel card " + c.state + (c.selected ? " picked" : "");
    const st = q(".status");
    st.className = "status s-" + c.state;
    q(".st").textContent = label[c.state];
    clearInterval(parts(c).timer);
    const run = q(".run");
    if (c.state === "working") {
      const est = PA.timings.avg(PA.settings.get("model"), PA.settings.get("thinking"));
      const tick = () => { run.textContent = `${Math.round((Date.now() - c.started) / 1000)} s${est ? ` · usually ~${est} s` : ""}`; };
      tick(); parts(c).timer = setInterval(tick, 1000);
    } else if (c.run) {
      const t = c.run.thinking === "default" ? "" : ` · thinking ${c.run.thinking}`;
      run.textContent = `${c.run.model}${t} · ${c.run.secs} s`;
    } else run.textContent = "";
    const f = c.found;
    const box = q(".found");
    box.className = "found" + (f.found ? " yes" : "");
    box.textContent = f.found
      ? `Metadata in file (${f.where.join(" + ")}): loaded into the fields`
      : `No title or keywords in file${f.hasExif ? " (camera data only)" : ""}`;
    const err = q(".err");
    err.hidden = !(c.state === "failed" || (c.state === "queued" && c.error));
    q(".retry").hidden = c.state !== "failed";
    q(".err-text").textContent = c.error || "";
    q(".gen").textContent = c.state === "done" || f.found ? "Regenerate" : "Generate";
    q(".gen").disabled = c.state === "working" || c.state === "queued";
    q(".exp").disabled = c.state === "working" || !(c.title.trim() || c.keywords.length);
    q(".saved").textContent = c.exported ? "✓ " + c.exported : "";
    q(".exp").textContent = c.handle ? "Save into file" : "Export JPEG";
    q(".exp").title = c.handle ? `Writes the metadata into ${c.name} itself` : "Save a copy with the metadata";
  }

  return {
    create,
    update(c, what) {
      if (!els.has(c.id)) return;
      if (what === "fields") fields(c);
      status(c);
    },
    remove(c) { const p = els.get(c.id); if (p) { clearInterval(p.timer); p.el.remove(); els.delete(c.id); } },
  };
})();
