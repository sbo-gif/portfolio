// Project data. Each entry becomes one node around the brain and one page in /projects/.
//   side:   "analytical"  -> left of the brain (left hemisphere)
//           "creative"    -> right of the brain (right hemisphere)
//           "integrative" -> below the brain, between the two (fibres from both hemispheres)
//   image:  path from the site root, e.g. "assets/projects/foo.jpg" ("" = placeholder)
//   page:   the project's own page, e.g. "projects/project-01.html"
// Placeholders for now: fill in title / tag / description / image later.
const SIDES = [
  ...Array(7).fill("analytical"),
  ...Array(7).fill("creative"),
  ...Array(4).fill("integrative"),
];
const TAGS = { analytical: "Analytical", creative: "Creative", integrative: "Analytical × Creative" };

window.PROJECTS = SIDES.map((side, i) => {
  const n = String(i + 1).padStart(2, "0");
  return {
    id: `project-${n}`,
    side,
    title: `Project ${n}`,
    tag: TAGS[side],
    description: "Short project description goes here. One or two sentences about the question, the method and the outcome.",
    image: "",
    page: `projects/project-${n}.html`,
  };
});
