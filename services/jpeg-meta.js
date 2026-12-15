// Read and write stock metadata inside a JPEG, with no libraries.
//
// What stock sites read:
//   XMP  (APP1, "http://ns.adobe.com/xap/1.0/"): dc:title, dc:description, dc:subject (keywords)
//   IPTC (APP13, "Photoshop 3.0", 8BIM resource 0x0404): 2:05 Object Name, 2:105 Headline,
//        2:120 Caption, 2:25 Keywords
// We write both, so every site finds the fields where it looks.
// EXIF (camera data) and every other segment are kept as they are.
window.PA = window.PA || {};
PA.jpegMeta = (() => {
  const XMP_SIG = "http://ns.adobe.com/xap/1.0/\0";
  const XMP_EXT_SIG = "http://ns.adobe.com/xmp/extension/\0";
  const EXIF_SIG = "Exif\0\0";
  const PS_SIG = "Photoshop 3.0\0";
  const NS_DC = "http://purl.org/dc/elements/1.1/";
  const NS_PS = "http://ns.adobe.com/photoshop/1.0/";
  const NS_RDF = "http://www.w3.org/1999/02/22-rdf-syntax-ns#";

  const enc = new TextEncoder();
  const dec = new TextDecoder("utf-8");

  const startsWith = (d, at, sig) => {
    if (at + sig.length > d.length) return false;
    for (let i = 0; i < sig.length; i++) if (d[at + i] !== sig.charCodeAt(i)) return false;
    return true;
  };

  // Split the header part of a JPEG (everything before the image data) into segments.
  function segments(d) {
    if (d[0] !== 0xff || d[1] !== 0xd8) throw new Error("Not a JPEG file.");
    const segs = [];
    let i = 2;
    while (i < d.length - 3) {
      if (d[i] !== 0xff) throw new Error("Broken JPEG header.");
      while (d[i + 1] === 0xff) i++; // fill bytes
      const marker = d[i + 1];
      if (marker === 0xda || marker === 0xd9) break; // image data starts / end
      if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) { i += 2; continue; }
      const len = (d[i + 2] << 8) | d[i + 3];
      segs.push({ marker, start: i, data: i + 4, end: i + 2 + len });
      i += 2 + len;
    }
    return { segs, rest: i };
  }

  const kind = (d, s) => {
    if (s.marker === 0xe1 && startsWith(d, s.data, XMP_SIG)) return "xmp";
    if (s.marker === 0xe1 && startsWith(d, s.data, XMP_EXT_SIG)) return "xmpExt";
    if (s.marker === 0xe1 && startsWith(d, s.data, EXIF_SIG)) return "exif";
    if (s.marker === 0xed && startsWith(d, s.data, PS_SIG)) return "ps";
    return "other";
  };

  // ---------- reading ----------
  function parseXmp(str) {
    const out = {};
    let doc;
    try { doc = new DOMParser().parseFromString(str.replace(/^[\s\S]*?(<x:xmpmeta|<rdf:RDF)/, "$1").replace(/<\?xpacket[\s\S]*$/, ""), "application/xml"); }
    catch { return out; }
    if (doc.getElementsByTagName("parsererror").length) return out;
    const alt = name => {
      const el = doc.getElementsByTagNameNS(NS_DC, name)[0];
      if (!el) return undefined;
      const lis = [...el.getElementsByTagNameNS(NS_RDF, "li")];
      const pick = lis.find(li => li.getAttribute("xml:lang") === "x-default") || lis[0];
      return (pick ? pick.textContent : el.textContent).trim();
    };
    const title = alt("title");
    const description = alt("description");
    const subj = doc.getElementsByTagNameNS(NS_DC, "subject")[0];
    const headline = doc.getElementsByTagNameNS(NS_PS, "Headline")[0];
    if (title) out.title = title;
    else if (headline) out.title = headline.textContent.trim();
    if (description) out.description = description;
    if (subj) out.keywords = [...subj.getElementsByTagNameNS(NS_RDF, "li")].map(li => li.textContent.trim()).filter(Boolean);
    return out;
  }

  // Photoshop APP13 body → list of 8BIM resources {id, name, data}
  function parse8bim(d, from, to) {
    const res = [];
    let k = from;
    while (k + 12 <= to && startsWith(d, k, "8BIM")) {
      const id = (d[k + 4] << 8) | d[k + 5];
      const nlen = d[k + 6];
      let p = k + 6 + 1 + nlen;
      if ((1 + nlen) % 2) p++;
      const size = ((d[p] << 24) | (d[p + 1] << 16) | (d[p + 2] << 8) | d[p + 3]) >>> 0;
      p += 4;
      res.push({ id, raw: d.subarray(k, p + size + (size % 2)), data: d.subarray(p, p + size) });
      k = p + size + (size % 2);
    }
    return res;
  }

  function parseIptc(d) {
    const out = {};
    const kw = [];
    let j = 0;
    while (j + 5 <= d.length && d[j] === 0x1c) {
      const rec = d[j + 1], ds = d[j + 2];
      let len = (d[j + 3] << 8) | d[j + 4];
      let p = j + 5;
      if (len & 0x8000) { // extended length
        const n = len & 0x7fff; len = 0;
        for (let q = 0; q < n; q++) len = len * 256 + d[p + q];
        p += n;
      }
      const v = dec.decode(d.subarray(p, p + len)).trim();
      if (rec === 2) {
        if (ds === 5) out.objectName = v;
        if (ds === 105) out.headline = v;
        if (ds === 120) out.description = v;
        if (ds === 25 && v) kw.push(v);
      }
      j = p + len;
    }
    if (kw.length) out.keywords = kw;
    out.title = out.headline || out.objectName;
    return out;
  }

  // → { hasExif, hasXmp, hasIptc, title, description, keywords, sources: {title:"XMP"...} }
  function read(buf) {
    const d = new Uint8Array(buf);
    const { segs } = segments(d);
    const r = { hasExif: false, hasXmp: false, hasIptc: false };
    let xmp = {}, iptc = {};
    for (const s of segs) {
      const k = kind(d, s);
      if (k === "exif") r.hasExif = true;
      if (k === "xmp") {
        r.hasXmp = true;
        xmp = parseXmp(dec.decode(d.subarray(s.data + XMP_SIG.length, s.end)));
      }
      if (k === "ps") {
        for (const b of parse8bim(d, s.data + PS_SIG.length, s.end)) {
          if (b.id === 0x0404) { r.hasIptc = true; iptc = parseIptc(b.data); }
        }
      }
    }
    r.title = xmp.title || iptc.title || "";
    r.description = xmp.description || iptc.description || "";
    r.keywords = (xmp.keywords && xmp.keywords.length ? xmp.keywords : iptc.keywords) || [];
    r.found = !!(r.title || r.description || r.keywords.length);
    r.where = [r.hasXmp && "XMP", r.hasIptc && "IPTC"].filter(Boolean);
    return r;
  }

  // ---------- writing ----------
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  function buildXmp({ title, description, keywords }) {
    const li = keywords.map(k => `<rdf:li>${esc(k)}</rdf:li>`).join("");
    const pad = (" ".repeat(99) + "\n").repeat(20); // room for other tools to edit in place
    return `<?xpacket begin="﻿" id="W5M0MpCehiHzreSzNTczkc9d"?>
<x:xmpmeta xmlns:x="adobe:ns:meta/" x:xmptk="Photo Attributor">
<rdf:RDF xmlns:rdf="${NS_RDF}">
<rdf:Description rdf:about="" xmlns:dc="${NS_DC}" xmlns:photoshop="${NS_PS}">
<dc:title><rdf:Alt><rdf:li xml:lang="x-default">${esc(title)}</rdf:li></rdf:Alt></dc:title>
<dc:description><rdf:Alt><rdf:li xml:lang="x-default">${esc(description)}</rdf:li></rdf:Alt></dc:description>
<dc:subject><rdf:Bag>${li}</rdf:Bag></dc:subject>
<photoshop:Headline>${esc(title)}</photoshop:Headline>
</rdf:Description>
</rdf:RDF>
</x:xmpmeta>
${pad}<?xpacket end="w"?>`;
  }

  // UTF-8 bytes, cut to max bytes without splitting a character.
  function utf8(s, max) {
    let b = enc.encode(s);
    if (b.length <= max) return b;
    let n = max;
    while (n > 0 && (b[n] & 0xc0) === 0x80) n--;
    return b.subarray(0, n);
  }

  function buildIptc({ title, description, keywords }) {
    const parts = [];
    const ds = (rec, num, bytes) => {
      const h = new Uint8Array([0x1c, rec, num, bytes.length >> 8, bytes.length & 0xff]);
      parts.push(h, bytes);
    };
    ds(1, 90, new Uint8Array([0x1b, 0x25, 0x47])); // character set: UTF-8
    ds(2, 0, new Uint8Array([0, 4]));               // record version
    if (title) ds(2, 5, utf8(title, 64));           // Object Name (spec max 64 bytes)
    if (title) ds(2, 105, utf8(title, 256));        // Headline
    if (description) ds(2, 120, utf8(description, 2000)); // Caption
    for (const k of keywords) ds(2, 25, utf8(k, 64));
    return concat(parts);
  }

  function concat(parts) {
    const n = parts.reduce((a, p) => a + p.length, 0);
    const out = new Uint8Array(n);
    let o = 0;
    for (const p of parts) { out.set(p, o); o += p.length; }
    return out;
  }

  const segment = (marker, body) => {
    const len = body.length + 2;
    if (len > 0xffff) throw new Error("Metadata too large for one JPEG segment.");
    return concat([new Uint8Array([0xff, marker, len >> 8, len & 0xff]), body]);
  };

  function resource8bim(id, data) {
    const size = data.length;
    const head = new Uint8Array([0x38, 0x42, 0x49, 0x4d, id >> 8, id & 0xff, 0, 0,
      (size >>> 24) & 0xff, (size >>> 16) & 0xff, (size >>> 8) & 0xff, size & 0xff]);
    return concat(size % 2 ? [head, data, new Uint8Array(1)] : [head, data]);
  }

  // Returns a new Uint8Array: the same JPEG with our XMP + IPTC, old ones replaced.
  function write(buf, meta) {
    const m = {
      title: (meta.title || "").trim(),
      description: (meta.description || "").trim(),
      keywords: (meta.keywords || []).map(k => k.trim()).filter(Boolean),
    };
    const d = new Uint8Array(buf);
    const { segs, rest } = segments(d);

    // keep other Photoshop resources (anything but IPTC) from an existing APP13
    let otherPs = [];
    for (const s of segs) if (kind(d, s) === "ps")
      otherPs = otherPs.concat(parse8bim(d, s.data + PS_SIG.length, s.end).filter(b => b.id !== 0x0404).map(b => b.raw));

    const xmpSeg = segment(0xe1, concat([enc.encode(XMP_SIG), enc.encode(buildXmp(m))]));
    const psSeg = segment(0xed, concat([enc.encode(PS_SIG), ...otherPs, resource8bim(0x0404, buildIptc(m))]));

    const kept = segs.filter(s => !["xmp", "xmpExt", "ps"].includes(kind(d, s)));
    // insert after the leading JFIF/EXIF segments, where readers expect XMP
    let at = 0;
    while (at < kept.length && (kept[at].marker === 0xe0 || kept[at].marker === 0xe1)) at++;

    const parts = [new Uint8Array([0xff, 0xd8])];
    kept.forEach((s, i) => {
      if (i === at) parts.push(xmpSeg, psSeg);
      parts.push(d.subarray(s.start, s.end));
    });
    if (at >= kept.length) parts.push(xmpSeg, psSeg);
    parts.push(d.subarray(rest));
    return concat(parts);
  }

  return { read, write };
})();
