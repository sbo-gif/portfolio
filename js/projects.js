// Project data. Each entry becomes one node around the mind.
// Placeholders for now: fill in title / tag / description / image / url later.
//   image: path like "assets/projects/foo.jpg" (leave "" for the placeholder)
//   url:   link for "Read more" (e.g. "projects/foo.html")
window.PROJECTS = Array.from({ length: 18 }, (_, i) => {
  const n = String(i + 1).padStart(2, "0");
  return {
    id: `project-${n}`,
    title: `Project ${n}`,
    tag: "Category",
    description: "Short project description goes here. One or two sentences about the question, the method and the outcome.",
    image: "",
    url: `#project-${n}`,
  };
});
