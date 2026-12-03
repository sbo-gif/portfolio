// Project data, shared by the main page (index.html) and the sandbox (sandbox.html).
//   side:   "analytical"  -> left of the brain
//           "creative"    -> right of the brain
//           "integrative" -> below the brain, linked to both hemispheres
//   title / tag / description: shown when the project is in focus
//   image:  main image, path from the site root ("" = placeholder)
//   page:   the full write-up page (used by the sandbox)
//   detail: condensed content shown in-page on the main site after "Read more"
//     subtitle, meta [[label, value]], summary, highlights [], figures [{src, caption, link}], links [{type, label, url}]

const OPENWATER_PAPER = "https://onlinelibrary.wiley.com/doi/full/10.1002/jum.16600";

const REAL_PROJECTS = [
  {
    id: "openwater",
    side: "analytical",
    title: "Openwater",
    tag: "Therapeutic ultrasound",
    description: "3.5 years of R&D at a deep-tech startup on non-invasive therapeutic ultrasound: neuromodulation of brain circuits and brain cancer therapy.",
    image: "assets/projects/openwater/headset.jpg",
    page: "projects/openwater.html",
    detail: {
      subtitle: "Non-invasive therapeutic ultrasound for brain diseases",
      meta: [
        ["Where", "Openwater · San Francisco, CA"],
        ["Duration", "3.5 years"],
        ["Collaborators", "Prof. John Allen, University of Arizona"],
      ],
      summary: "At Openwater, a deep-tech startup building low-cost, portable, open-source technologies for the non-invasive detection and treatment of disease, I was a major contributor to systems that apply therapeutic ultrasound to (1) neuromodulate brain circuits and (2) treat brain cancer.",
      highlights: [
        "Laid the groundwork of the neuromodulation program with acoustic simulations and in vitro anatomical studies that set design and validation requirements.",
        "Designed fixtures for, and ran, verification studies of the wearable, steerable ultrasound array prototypes.",
        "One of 3 engineers integrating the system for clinical studies on depression with the University of Arizona.",
        "Spearheaded the hardware of a low-frequency ultrasound system for cell and mouse studies on selectively killing cancer cells.",
      ],
      figures: [
        { src: "assets/projects/openwater/headset.jpg", caption: "Neuromodulation headset", link: OPENWATER_PAPER },
        { src: "assets/projects/openwater/system-diagram.jpg", caption: "LIFU neuromodulation system", link: OPENWATER_PAPER },
        { src: "assets/projects/openwater/treatment-planning.jpg", caption: "Treatment planning", link: OPENWATER_PAPER },
        { src: "assets/projects/openwater/pulse-sequences.jpg", caption: "Pulse sequences", link: OPENWATER_PAPER },
      ],
      figureCredit: "Figures: Bawiec et al. (2024), Journal of Ultrasound in Medicine",
      links: [
        { type: "Journal article", label: "Bawiec et al. (2024), J. Ultrasound in Medicine", url: OPENWATER_PAPER },
        { type: "Conference poster", label: "Schachtner et al., SPR 2024", url: "https://apsychoserver.psychofizz.psych.arizona.edu/JJBAReprints/SPR2024/Schachtner_et_al_SPR2024.pdf" },
        { type: "Pre-print", label: "medRxiv 2024.05.16.24307494", url: "https://www.medrxiv.org/content/10.1101/2024.05.16.24307494v1.full" },
        { type: "Documentation", label: "Openwater Wiki: Oncolysis", url: "https://wiki.openwater.health/index.php/Oncolysis" },
      ],
    },
  },
];

// ---- Placeholders (replace one by one) ----
const PLACEHOLDER_SIDES = [
  ...Array(3).fill("analytical"),   // project-02 … project-04
  ...Array(3).fill("creative"),     // project-05 … project-07
  ...Array(2).fill("integrative"),  // project-08 … project-09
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
      detail: {
        subtitle: "Project subtitle",
        meta: [["Where", "—"], ["Year", "—"], ["Role", "—"]],
        summary: "A condensed summary of the project: the question, the approach and the result, in two or three sentences.",
        highlights: ["Key contribution or result one.", "Key contribution or result two.", "Key contribution or result three."],
        figures: [],
        links: [],
      },
    };
  }),
];
