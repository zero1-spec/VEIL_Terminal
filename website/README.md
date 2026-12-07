# Veil website

The launch page for Veil: one static page (`index.html`) with plain CSS and JS, no build step.
It is separate from the app (the repo's root `index.html`, `src/` and `vite.config.ts` are the Tauri app).

## Preview

Serve this folder over http (the page loads ES modules, so `file://` will not run its scripts):

```powershell
npx serve website
```

or, with Python:

```powershell
python -m http.server 8080 --directory website
```

Then open the address it prints.

## Contents

- `index.html`: the page.
- `assets/img/`: crops of the screenshots in `docs/`, converted to WebP.
- `assets/img/veil-logo.svg`, `favicon.svg`: copies of the repo's `veil-logo.svg`.
- `assets/fonts/`: JetBrains Mono from `src/assets/fonts` (SIL OFL 1.1, see `OFL.txt`).
- `assets/icons/`: real shell and tool logos (CC0 / MIT, see `icons-credits.json`).
- `assets/site.css`, `assets/site.js`: the page's own motion layer: the aurora hero (modelled on the
  app's `src/backdrop.ts`), the 3D window, the marquee, the live theme switcher (Ctrl+Shift+Y), scroll
  reveals, card lights, keycaps and the typing terminal. All of it rests under prefers-reduced-motion.
- the rest of `assets/`: the design kit's runtime CSS and JS (grid, buttons, nav).
- `.taste-skill/` and `shots/`: checker output, not part of the site; safe to delete or ignore.

## Deploy to GitHub Pages

Option A, no workflow: push the `website/` folder's contents to a `gh-pages` branch and pick
that branch under Settings > Pages.

Option B, a workflow: add `.github/workflows/pages.yml` that uploads `website/` with
`actions/upload-pages-artifact` (path: `website`) and deploys it with `actions/deploy-pages`,
then set Settings > Pages > Source to "GitHub Actions". The site would then live at
`https://zero1-spec.github.io/VEIL_Terminal/`.

Once the site has its final address, add `<link rel="canonical">` in the page's `<head>` and
make `og:image` an absolute URL to `share.jpg`.
