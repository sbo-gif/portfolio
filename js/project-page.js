// Fills the shared parts of a project page (title, tag, summary, hero image,
// previous/next links) from js/projects.js, using <body data-project="...">.
// The long-form text lives in each project's own HTML file.
(() => {
  const id = document.body.dataset.project;
  const all = window.PROJECTS || [];
  const p = all.find(x => x.id === id);
  if (!p) return;

  document.body.classList.add(p.side);
  document.title = `${p.title} · Portfolio`;
  const set = (sel, text) => { const el = document.querySelector(sel); if (el && !el.dataset.keep) el.textContent = text; };
  set("[data-field=tag]", p.tag);
  set("[data-field=title]", p.title);
  set("[data-field=summary]", p.description);

  const hero = document.querySelector("[data-field=image]");
  if (hero && p.image) {
    hero.classList.remove("placeholder");
    hero.textContent = "";
    hero.style.backgroundImage = `url("../${p.image}")`;
  }

  // Previous / next within the same hemisphere
  const group = all.filter(x => x.side === p.side);
  const i = group.indexOf(p);
  const link = (x, cls, label) => x
    ? `<a class="${cls}" href="../${x.page}"><small>${label}</small>${x.title}</a>` : "";
  const pager = document.querySelector(".pager");
  if (pager && group.length > 1) {
    pager.innerHTML =
      link(group[(i - 1 + group.length) % group.length], "prev", "← Previous") +
      link(group[(i + 1) % group.length], "next", "Next →");
  }
})();
