// Model, API key and the base prompt button.
// The model list comes from the key itself: it stays greyed out until the key is checked.
window.PA = window.PA || {};
PA.settingsBar = {
  mount(root) {
    root.innerHTML = `
      <section class="panel settings">
        <div><label class="lab" for="pa-model">Model</label>
          <select id="pa-model" disabled><option>Check the key first</option></select></div>
        <div><label class="lab" for="pa-thinking">Thinking</label>
          <select id="pa-thinking">
            <option value="default">Model default</option>
            <option value="minimal">Minimal · fastest</option>
            <option value="low">Low</option>
            <option value="medium">Medium</option>
            <option value="high">High · slowest</option>
          </select></div>
        <div><label class="lab" for="pa-key">Gemini API key · stays in this browser</label>
          <div class="keyrow"><input id="pa-key" type="password" spellcheck="false" autocomplete="off" placeholder="Paste your key from Google AI Studio">
          <span class="keystate" id="pa-keystate"></span></div></div>
        <div><button id="pa-check">Check key</button></div>
        <div><button id="pa-prompt">Base prompt…</button></div>
        <div><button id="pa-gear" class="gear" title="Settings: limits, pacing" aria-label="Settings"><span>⚙</span></button></div>
      </section>`;
    const $ = id => root.querySelector("#" + id);
    const model = $("pa-model"), key = $("pa-key"), state = $("pa-keystate");
    const show = (text, cls = "") => { state.textContent = text; state.className = "keystate " + cls; };

    const lock = text => {
      model.innerHTML = `<option>${text}</option>`;
      model.disabled = true;
    };
    // Recommended = stable Flash / Flash-Lite (plain names, no preview/exp/latest), newest first.
    const STABLE = /^gemini-(\d+(?:\.\d+)?)-flash(-lite)?$/;
    const ver = n => parseFloat(n.match(STABLE)[1]);
    let names = [];
    const optionText = n => {
      const avg = PA.timings.avg(n, PA.settings.get("thinking"));
      return avg ? `${n} · ~${avg} s` : n;
    };
    const render = () => {
      if (!names.length) return;
      const pick = PA.settings.get("model");
      const rec = names.filter(n => STABLE.test(n)).sort((a, b) => ver(b) - ver(a) || a.length - b.length);
      const rest = names.filter(n => !STABLE.test(n));
      const opts = list => list.map(n => `<option value="${n}"${n === pick ? " selected" : ""}>${optionText(n)}</option>`).join("");
      model.innerHTML = (rec.length ? `<optgroup label="Recommended">${opts(rec)}</optgroup>` : "")
        + `<optgroup label="All models">${opts(rest)}</optgroup>`;
      model.disabled = false;
    };
    const fill = list => {
      names = list;
      const saved = PA.settings.get("model");
      // keep the saved choice; otherwise the newest recommended model
      const rec = names.filter(n => STABLE.test(n)).sort((a, b) => ver(b) - ver(a));
      PA.settings.set("model", names.includes(saved) ? saved : rec[0] || names[0]);
      render();
    };
    PA.store.on("timings", render);

    const check = async () => {
      const k = key.value.trim();
      PA.settings.set("key", k);
      if (!k) { lock("Check the key first"); show("no key"); return; }
      lock("Checking…"); show("checking…");
      try {
        const names = await PA.gemini.listModels(k);
        if (!names.length) { lock("No models for this key"); show("no usable models", "bad"); return; }
        fill(names);
        show("● connected", "ok"); state.title = `${names.length} models available for this key`;
      } catch (e) {
        lock("Check the key first");
        show(e.reason || e.message, "bad");
      }
    };

    key.value = PA.settings.get("key");
    const thinking = $("pa-thinking");
    thinking.value = PA.settings.get("thinking");
    thinking.addEventListener("change", () => { PA.settings.set("thinking", thinking.value); render(); });
    model.addEventListener("change", () => PA.settings.set("model", model.value));
    key.addEventListener("input", () => { lock("Check the key first"); show(key.value.trim() ? "not checked" : "no key"); });
    key.addEventListener("change", check);
    $("pa-check").onclick = check;
    $("pa-prompt").onclick = () => PA.promptDialog.open();
    $("pa-gear").onclick = () => PA.settingsDialog.open();

    // a saved key is checked on open, so the list is ready without a click
    if (key.value) check(); else show("no key");
  },
};
