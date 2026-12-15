// Gemini API calls, straight from the browser with the user's own key.
window.PA = window.PA || {};
PA.gemini = (() => {
  const BASE = "https://generativelanguage.googleapis.com/v1beta";
  const LIMITS = { title: 200, description: 200, keywords: 50 };

  const fail = reason => { const e = new Error(reason); e.reason = reason; return e; };

  async function call(url, key, body) {
    let res;
    try {
      res = await fetch(url, {
        method: body ? "POST" : "GET",
        headers: { "x-goog-api-key": key, ...(body ? { "Content-Type": "application/json" } : {}) },
        body: body ? JSON.stringify(body) : undefined,
      });
    } catch {
      throw fail("No connection to the model (offline, or the request was blocked).");
    }
    let json = {};
    try { json = await res.json(); } catch {}
    if (res.ok) return json;
    const msg = (json.error && json.error.message) || "";
    if (res.status === 429) throw fail("Rate limit: the model asked to slow down.");
    if (res.status === 400 && /api key/i.test(msg)) throw fail("Bad API key.");
    if (res.status === 400 && /thinking/i.test(msg)) throw fail("This model doesn't support that thinking level. Try another one, or Model default.");
    if (res.status === 401 || res.status === 403) throw fail("Key not allowed for this model or API.");
    if (res.status === 404) throw fail("Model not found. Check the model name.");
    if (res.status === 413 || /too large|payload/i.test(msg)) throw fail("Image too big for the model.");
    if (res.status >= 500) throw fail(`Model service error (${res.status}). Try again in a bit.`);
    throw fail(`Request rejected (${res.status})${msg ? ": " + msg.slice(0, 140) : ""}`);
  }

  function clean(out) {
    const seen = new Set();
    const keywords = (Array.isArray(out.keywords) ? out.keywords : [])
      .map(k => String(k).trim()).filter(k => k && !seen.has(k.toLowerCase()) && seen.add(k.toLowerCase()))
      .slice(0, LIMITS.keywords);
    return {
      title: String(out.title || "").trim().slice(0, LIMITS.title),
      description: String(out.description || "").trim().slice(0, LIMITS.description),
      keywords,
    };
  }

  // → { title, description, keywords[] }
  // Gemini 3+ takes a thinking level; Gemini 2.5 takes a token budget instead.
  const BUDGET_25 = { minimal: 0, low: 1024, medium: 8192, high: -1 };
  function thinkingConfig(model, thinking) {
    if (!thinking || thinking === "default") return null;
    return /gemini-2\./.test(model) ? { thinkingBudget: BUDGET_25[thinking] } : { thinkingLevel: thinking };
  }

  async function generate({ key, model, prompt, context, imageB64, thinking }) {
    if (!key) throw fail("No API key. Paste it in the bar at the top.");
    let text = prompt.trim();
    if (context && context.trim()) text += `\n\nContext for this image (focus on this): ${context.trim()}`;
    const body = {
      contents: [{ parts: [{ text }, { inline_data: { mime_type: "image/jpeg", data: imageB64 } }] }],
      generationConfig: {
        responseMimeType: "application/json",
        responseSchema: {
          type: "OBJECT",
          properties: {
            title: { type: "STRING" },
            description: { type: "STRING" },
            keywords: { type: "ARRAY", items: { type: "STRING" } },
          },
          required: ["title", "description", "keywords"],
        },
      },
    };
    const tc = thinkingConfig(model, thinking);
    if (tc) body.generationConfig.thinkingConfig = tc;
    const json = await call(`${BASE}/models/${encodeURIComponent(model)}:generateContent`, key, body);
    const cand = json.candidates && json.candidates[0];
    const part = cand && cand.content && cand.content.parts && cand.content.parts.find(p => p.text);
    if (!part) throw fail("The model returned nothing (blocked or empty answer).");
    let out;
    try { out = JSON.parse(part.text); } catch { throw fail("The model's answer wasn't valid JSON."); }
    return clean(out);
  }

  // → model names that can take images and text
  async function listModels(key) {
    if (!key) throw fail("No API key.");
    const json = await call(`${BASE}/models?pageSize=200`, key);
    return (json.models || [])
      .filter(m => (m.supportedGenerationMethods || []).includes("generateContent"))
      .map(m => m.name.replace(/^models\//, ""))
      .filter(n => /^gemini/.test(n) && !/tts|image|live|audio|embedding/.test(n));
  }

  return { generate, listModels, LIMITS };
})();
