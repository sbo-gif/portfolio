# Portfolio

Static site with no build step, hosted on GitHub Pages. Open `index.html` locally, or serve it with `python3 -m http.server`.

## Structure
- `index.html`: landing page: brain map (full screen), then About and Contact sections below.
  Edit the About/Contact text directly in this file.
- `js/projects.js`: **project data**. Each entry is one node plus one page.
  - `side: "analytical"`: left of the brain; `"creative"`: right; `"integrative"`: below, linked to both hemispheres.
- `js/main.js`: canvas drawing: static brain constellation and nodes, plus the one animation (sound waves turning into brain waves)
- `projects/project-XX.html`: one page per project. Write the long-form text here.
  Title, tag, summary, hero image and previous/next links come from `js/projects.js`.
- `projects/_template.html`: copy this to add a project (replace `{{ID}}`)
- `css/style.css`, `css/project.css`: styles
- `assets/`: images (e.g. `assets/projects/<name>.jpg`)

## Adding a project
1. Add an entry to `js/projects.js` (`id`, `side`, `title`, `tag`, `description`, `image`, `page`).
2. Copy `projects/_template.html` to `projects/<id>.html` and set `data-project="<id>"`.

## Updating
GitHub Pages lets browsers cache CSS/JS for ~10 minutes. After changing a CSS or JS file,
bump the `?v=` number on its `<link>`/`<script>` tags (in `index.html` and `projects/*.html`)
so visitors get the new version immediately.

## Sandbox
`sandbox.html` (not linked anywhere, `noindex`) shows the very first colourful head-profile
version, using the same project data. Its code lives in `sandbox/` and is independent of the
main page, so it is safe to experiment there.
