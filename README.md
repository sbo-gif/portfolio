# Portfolio

Static site with no build step, hosted on GitHub Pages. Open `index.html` locally, or serve it with `python3 -m http.server`.

## Main page (`index.html`)
A single screen (no page scroll on desktop):
- identity widget (name, LinkedIn, CV) fixed on the left; on mobile it sits below the brain;
- brain constellation with 9 project nodes. Hovering a node (or the 15 s auto-rotation) opens a frameless
  spotlight with a large image; the rest of the network bends out of its way;
- "Read more" swaps the brain for a condensed project view on the same page (`#/<id>` in the URL).

Files:
- `js/projects.js`: **project data**, shared with the sandbox. One entry per node.
  - `side: "analytical"`: left of the brain; `"creative"`: right; `"integrative"`: below.
  - `detail`: the condensed content shown in-page (subtitle, meta, summary, highlights, figures, links).
  - `page`: the long-form write-up (used by the sandbox and the "Full write-up" link).
- `js/main.js`: canvas drawing, focus/warp interaction and the in-page project view
- `css/style.css`: styles of the main page

## Sandbox (hidden, `noindex`)
- `sandbox.html`: the previous version: scrolling landing page with About/Contact, and "Read more"
  opening the separate pages in `projects/`. Code: `sandbox/v2-main.js`, `sandbox/v2-style.css`.
- `sandbox/v1-head.html`: the very first colourful head-profile version.
- `projects/<id>.html`: long-form pages (copy `projects/_template.html` and set `data-project`). Style: `css/project.css`.

## Adding a project
1. Add an entry to `js/projects.js` (`id`, `side`, `title`, `tag`, `description`, `image`, `page`, `detail`).
2. Optionally copy `projects/_template.html` to `projects/<id>.html` for the long-form page.
3. Images go in `assets/projects/<id>/`.

## Updating
GitHub Pages lets browsers cache CSS/JS for ~10 minutes. After changing a CSS or JS file,
bump the `?v=` number on its `<link>`/`<script>` tags so visitors get the new version immediately.
