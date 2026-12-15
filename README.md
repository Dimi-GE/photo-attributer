# Photo Attributor

Writes stock-photo metadata (title, description, keywords) into JPEGs, using your own Gemini API key.

Drop photos in, add optional context per image, generate, check the fields, save. The metadata goes into the file itself (XMP and IPTC, the fields Adobe Stock, Shutterstock and similar sites read). The photo itself isn't re-encoded.

## Use it
- Online: https://dimi-ge.github.io/photo-attributor/
- Offline: download the repository and double-click `start.bat` (or open `index.html`).

You need a Gemini API key from Google AI Studio. Paste it in the bar at the top and click **Check key**.

## Privacy
Everything runs in your browser. There is no server. Your key and settings stay in your browser's storage. Photos go only to the model you pick, as a scaled-down copy (1600 px); the full-size file never leaves your computer.

## Browsers
Chrome or Edge work best: they can save straight into your original files and export to a folder in one step. Other browsers save copies through downloads.

---

© 2026 DGE (Dmytro Bielyi). Licensed under CC BY-NC-ND 4.0 (see LICENSE): you may use and share it unchanged, for non-commercial purposes, with credit. No modified versions may be shared.
