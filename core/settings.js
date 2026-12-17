// Settings kept in this browser only (localStorage). The API key never leaves this machine except to the model.
window.PA = window.PA || {};
PA.settings = (() => {
  const DEFAULT_PROMPT = `You write metadata for stock photography sites (Adobe Stock, Shutterstock).
Look at the image and return:
- title: one plain, descriptive sentence, under 200 characters, no brand names, no quotes.
- description: one or two sentences, under 200 characters, saying what is shown and where it could be used.
- keywords: 30 to 49 single words or short phrases, most important first, lowercase, no duplicates, no brand names.
Describe only what is visible. English only.`;
  const KEYS = { key: "pa.apiKey", model: "pa.model", prompt: "pa.basePrompt", thinking: "pa.thinking", limTitle: "pa.limTitle", limDesc: "pa.limDesc", limKw: "pa.limKw", gap: "pa.gap" };
  // thinking: "default" leaves it to the model; otherwise minimal | low | medium | high
  const DEFAULTS = { key: "", model: "gemini-3.5-flash", prompt: DEFAULT_PROMPT, thinking: "default", limTitle: "200", limDesc: "200", limKw: "50", gap: "20" };
  const read = k => { try { const v = localStorage.getItem(KEYS[k]); return v === null ? DEFAULTS[k] : v; } catch { return DEFAULTS[k]; } };
  const write = (k, v) => { try { localStorage.setItem(KEYS[k], v); } catch {} };
  return {
    DEFAULT_PROMPT,
    DEFAULT_MODEL: DEFAULTS.model,
    DEFAULTS,
    get: read,
    set: write,
    reset: k => { try { localStorage.removeItem(KEYS[k]); } catch {} },
  };
})();
