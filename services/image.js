// Image helpers: size info and a smaller copy for the model (cheaper and faster than the full file).
window.PA = window.PA || {};
PA.image = (() => {
  const MAX_SIDE = 1600;

  async function load(file) {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    return { img, url, width: img.naturalWidth, height: img.naturalHeight };
  }

  // → base64 JPEG, longest side ≤ MAX_SIDE
  function forModel(img) {
    const s = Math.min(1, MAX_SIDE / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement("canvas");
    c.width = Math.round(img.naturalWidth * s);
    c.height = Math.round(img.naturalHeight * s);
    c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85).split(",")[1];
  }

  return { load, forModel };
})();
