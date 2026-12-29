# CompressIt
Free image compression that runs entirely in the browser. No backend, build step or dependencies.

## Run locally
Run `python3 -m http.server 8000` in this folder, then open http://localhost:8000.

## Deploy on GitHub Pages
1. Open repository Settings, then Pages.
2. Under "Build and deployment", choose "Deploy from a branch".
3. Choose `main` and `/ (root)`, then Save.
4. Your site appears at https://igiamadeveloper.github.io/CompressIT/.

## Notes
- PNG to PNG is lossless re-encoding; use WebP or JPEG for real savings.
- Metadata is removed and animation is flattened to one frame.
- Images over 40 megapixels are refused.
- Fonts load from Google Fonts. Self-host them for zero third-party requests.
- No batch download: downloads are per image.
