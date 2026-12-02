// Project data. Each entry becomes one node around the brain and one page in /projects/.
//   side:   "analytical"  -> left of the brain (left hemisphere)
//           "creative"    -> right of the brain (right hemisphere)
//           "integrative" -> below the brain, between the two (fibres from both hemispheres)
//   title:  short name (shown in the circle and under the brain)
//   tag:    small label above the title
//   description: 1–2 sentences for the hover circle
//   image:  path from the site root ("" = placeholder); shown round in the hover circle
//   page:   the project's own page

// ---- Real projects ----
const REAL_PROJECTS = [
  {
    id: "openwater",
    side: "analytical",
    title: "Openwater",
    tag: "Therapeutic ultrasound",
    description: "3.5 years of R&D at a deep-tech startup on non-invasive therapeutic ultrasound: neuromodulation of brain circuits and brain cancer therapy.",
    image: "assets/projects/openwater/headset.jpg",
    page: "projects/openwater.html",
  },
];

// ---- Placeholders (to be replaced one by one) ----
const PLACEHOLDER_SIDES = [
  ...Array(6).fill("analytical"),   // project-02 … project-07
  ...Array(7).fill("creative"),     // project-08 … project-14
  ...Array(4).fill("integrative"),  // project-15 … project-18
];
const TAGS = { analytical: "Analytical", creative: "Creative", integrative: "Analytical × Creative" };

window.PROJECTS = [
  ...REAL_PROJECTS,
  ...PLACEHOLDER_SIDES.map((side, i) => {
    const n = String(i + 2).padStart(2, "0");
    return {
      id: `project-${n}`,
      side,
      title: `Project ${n}`,
      tag: TAGS[side],
      description: "Short project description goes here. One or two sentences about the question, the method and the outcome.",
      image: "",
      page: `projects/project-${n}.html`,
    };
  }),
];
