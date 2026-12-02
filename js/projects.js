// Project data. Each entry becomes one node around the brain and one page in /projects/.
//   side:   "analytical" -> left hemisphere, "creative" -> right hemisphere
//   image:  path from the site root, e.g. "assets/projects/foo.jpg" ("" = placeholder)
//   page:   the project's own page, e.g. "projects/project-01.html"
// Placeholders for now: fill in title / tag / description / image later.
window.PROJECTS = Array.from({ length: 18 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  const side = i < 9 ? "analytical" : "creative";
  return {
    id: `project-${n}`,
    side,
    title: `Project ${n}`,
    tag: side === "analytical" ? "Analytical" : "Creative",
    description: "Short project description goes here. One or two sentences about the question, the method and the outcome.",
    image: "",
    page: `projects/project-${n}.html`,
  };
});
