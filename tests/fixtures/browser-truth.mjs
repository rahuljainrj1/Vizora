import { truth } from "./catalogue-truth.mjs";

// Partial railing annotations. Unlabelled fields must never count toward
// complete-record accuracy. Printed model codes include component suffixes.
const core = [];
function add(page, sku, extra = {}) {
  core.push({ page, sku, ...extra });
}
const prices = [
  [1500, 1625, 2250],
  [1500, 1625, 2250],
  [1500, 1625, 2250],
  [1625, 1750, 2375],
  [1250, 1375, 1875],
  [3000, 3250, 4250],
  [3000, 3250, 4250],
  [1625, 1750, 2375],
  [2000, 2125, 3125],
  [4000, 4250, 5550],
];
for (let i = 1; i <= 10; i++) {
  const page = i + 2,
    n = String(i).padStart(2, "0");
  add(page, "CBP-" + n, {
    prices: prices[i - 1],
    ...(i === 1
      ? {
          photo: [42, 516, 258, 748],
          name: "Brackets with Continuous Profile",
          attributes: { thickness: "12 mm" },
        }
      : {}),
  });
  for (const suffix of ["BRT", "EC Bottom", i === 2 ? "Slotted" : "EC Slotted"])
    add(page, "CBP " + (i === 9 && suffix === "BRT" ? "9" : n) + " " + suffix, { parent: "CBP-" + n });
  if (i <= 2 || i === 7) add(page, "CBP " + n + (i === 7 ? " CV" : " Cover"), { parent: "CBP-" + n });
}
add(13, "CBRT-01");
add(13, "CBRT-02");
for (let i = 1; i <= 14; i++) {
  const title = {
    3: "Round",
    8: "Oval",
    9: "Half Round",
    11: "Incline",
    12: "Single LED",
    13: "Dual LED",
    14: "Single LED",
  }[i];
  for (const suffix of [title ?? "", "90° Bend", "WC", "End Cap", "180° Jointer"])
    add(14 + Math.floor((i - 1) / 5), ("CHR-" + i + " " + suffix).trim());
}
for (let i = 1; i <= 25; i++) if (i !== 6) add(i < 8 ? 17 : i < 13 ? 18 : i < 22 ? 19 : 20, "CRS-" + i);
for (const [page, codes] of [
  [20, "CSBC-1 CSBC-2 CSBC-3 CSBC-4 CRMF-01 CRDC-01 CRE-2 CRE-3"],
  [21, "CRE-5 CRE-6 CRE-7 CRA-4(Flat) CRA-5(Curve) CRA-7 CRA-8 CRA-9 CRAJ-1 CRAJ-2 CRAJ-3 CRAJ-4"],
  [22, "CRAJ-5"],
])
  for (const sku of codes.split(" ")) add(page, sku);
["50mm (Round)", "(40x40)", "(40x60)", "(50x50)"].forEach((size, i) => {
  for (const suffix of [size, "WC", "(90º)", "(180º)", "EC"]) add(22, "CSHR-" + (i + 1) + " " + suffix);
});
const aluminium = [];
for (const [start, list] of [
  [
    6,
    "BRCV 63100/BRCV 82100/BRCV 5590 (A)/BRCV 5590 (B)/BRCV 65102/BRCV 85141 (A)/BRCV 85141 (B)/BRCV 113143/BS 8598/BS 63100/BS 82100/BS 85141/BS 5671/CPT 45121/CPT 3581/CPT 5671/CS 45121/CS 3581/CS 65102 (A)/CS 65102 (B)/CS 5590 (A)/CS 5590 (B)/FM 65102/FM 113143",
  ],
  [32, "SS 01/SS 02/SP 1/SP 2/SP 3/SP 4/SP 5/TS 1/TS 2/TS 3/TS 4/TFL 1/TFL 2/TFL 3/TRB 1/TSB 6/TSB 7"],
  [49, "B-1/B-2/B-3/B-4"],
])
  list.split("/").forEach((sku, i) =>
    aluminium.push({
      page: start === 49 ? 49 : start + i,
      sku,
      ...(start === 49
        ? { name: "GLASS TO HANDRAIL FITTING BRACKETS", photo: [104, 78 + i * 228, 464, 282 + i * 228] }
        : { photo: [662, start === 6 ? 311 : 235, 962, 667] }),
    }),
  );
for (const page of [52, 53]) {
  const group = page === 52 ? "1" : "2";
  "SD12 SD11 TH01 STH51 TPH61 RH22 NR41 NR43 NR45 T31 T32 TR72 TR71".split(" ").forEach((s, i) => {
    const x = 34 + (i === 12 ? 1 : i % 3) * 318,
      y = 74 + Math.floor(i / 3) * 179;
    const name = [
      "DOUBLE SOAP DISH",
      "SOAP DISH",
      "TOOTHBRUSH HOLDER",
      "SOAP DISH WITH TOOTHBRUSH HOLDER",
      "TISSUE PAPER HOLDER",
      "ROB HOOK",
      "NAPKIN RING",
      "NAPKIN RING",
      "NAPKIN RING",
      "TOWEL ROD",
      "DOUBLE TOWEL ROD",
      "TOWEL RACK",
      "TOWEL RACK",
    ][i];
    aluminium.push({
      page,
      name,
      sku: s.slice(0, -2) + " " + group + s.slice(-2),
      photo: [x, y, x + 294, y + 153],
    });
  });
}
export const samples = {
  "02_tile-catalogue_grid.pdf": truth[0].map((r) => ({
    ...r,
    attributes: { ...r.attributes, category: "Flooring", brand: "STONELINE TILES" },
  })),
  "05_decor-swatch-sheet.pdf": truth[1].map((r) => ({
    ...r,
    attributes: { ...r.attributes, category: "Cabinet Finishes", brand: "ORRIN SURFACES" },
  })),
  "kitchenbook-2.pdf": truth[3].map((row) => {
    if (row.sku === "GR") return { ...row, name: "round handle" };
    if (row.photo !== null) return row;
    // Printed spreads, excluding footer captions, adjacent details and drawings.
    const panels = {
      16: [500, 115, 1000, 895],
      19: [297, 69, 956, 756],
      20: [44, 69, 702, 756],
      28: [713, 139, 956, 656],
      41: [544, 207, 641, 314],
    };
    return {
      ...row,
      photo: panels[row.page] ?? [21, 34, 979, 904],
      ...(row.page === 16
        ? {
            variants: [
              "oak, Clara 144 fabric, dark brown leather piping",
              "walnut, black leather with taupe leather piping",
            ],
          }
        : {}),
    };
  }),
  "core-railing-catalogue.pdf": core,
  "aluminium-railing.pdf": aluminium,
};

// Price lists in printed column order. Keep numeric checks independent of the parser.
const brackets = [[1375, 2750], [1375, 2750], [750], [850], [625], [1500], [1500], [850], [1000], [2000]];
const handrails = [
  [[750, 875, 1500], [1625, 1750, 2500], [1000, 1060, 1625], [700, 800, 1250], [1500]],
  [[875, 1000, 1625], [1750, 1875, 2500], [1125, 1200, 1750], [700, 800, 1250], [1600]],
  [[750, 875, 1500], [1625, 1750, 2500], [1000, 1060, 1625], [700, 800, 1250], [400]],
  [[600, 650, 1250], [1500, 1625, 2250], [900, 950, 1625], [600, 650, 1125], [400]],
  [[650, 700, 1350], [1500, 1625, 2250], [900, 950, 1625], [600, 650, 1125], [400]],
  [[800, 900, 1500], [1750, 1875, 2500], [1125, 1200, 1750], [700, 800, 1250], [400]],
  ...[
    [700, 750, 1375],
    [875, 1000, 1625],
    [900, 1000, 1750],
    [1000, 1125, 1875],
  ].map((a) => [a, [450], [1125, 1200, 1750], [700, 800, 1250], [400]]),
  [[1000, 1100, 1750], [2000, 2100, 3000], [1250, 1300, 1750], [700, 800, 1250], [400]],
  ...[2000, 2000, 450].map((a) => [[1125, 1250, 1750], [a], [1125, 1200, 1750], [700, 800, 1250], [400]]),
];
const dual = [1500, 2500, 2125, 3125, 3000, 4000, 3125, 4500];
const spigots = [
  null,
  dual,
  [3000, 3250, 4500],
  [1500],
  dual,
  [2000],
  null,
  [1125, 1375, 1625],
  [1375, 1625, 1875],
  [1625, 2125],
  [2500],
  [2375],
  [2750, 3250],
  [3500],
  [3125],
  [4500, 6500],
  [3500],
  [3500],
  [3750],
  [3750],
  [4000],
  [3500],
  [4000],
  [12000],
  [5500],
  [5500],
];
const parts = [
  [200],
  [200],
  [300],
  [200],
  [65],
  [250],
  [1000],
  [1250],
  [600],
  [1100],
  [1000],
  [1500],
  [1500],
  [1125],
  [1125],
  [1000],
  [2000, 3000],
  [2250, 3125, 2375, 3250],
  [2500, 3250],
  [2500, 3250],
  [2000, 2125, 2125],
];
for (const row of core) {
  const { sku, page } = row;
  if (page <= 12 && row.parent)
    row.prices = sku.endsWith("BRT")
      ? brackets[page - 3]
      : sku.endsWith("Cover")
        ? [250]
        : sku.endsWith("CV")
          ? [320]
          : [page <= 7 ? 600 : page <= 11 ? 700 : 800];
  if (page === 13) row.prices = sku.endsWith("01") ? [1500, 1750, 2500] : [1625, 1875, 2625];
  if (sku.startsWith("CHR-"))
    row.prices =
      handrails[Number(sku.match(/\d+/)[0]) - 1][
        sku.includes("90°")
          ? 1
          : sku.includes("WC")
            ? 2
            : sku.includes("End Cap")
              ? 3
              : sku.includes("180°")
                ? 4
                : 0
      ];
  if (sku.startsWith("CRS-")) row.prices = spigots[Number(sku.slice(4))];
  if (sku.startsWith("CSHR"))
    row.prices = sku.includes("WC")
      ? [1125, 1625]
      : sku.includes("90º")
        ? [1625, 3125]
        : sku.includes("180º")
          ? [1500, 2875]
          : sku.includes("EC")
            ? [1000, 1500]
            : Number(sku[5]) < 3
              ? [750, 1500]
              : [850, 1625];
  if (!row.prices) row.prices = parts.shift();
}

function finishLine(page, y, labels) {
  labels.forEach((name, i) => {
    const x = 179 + i * 200;
    aluminium.push({ page, name, attributes: { finish: name }, photo: [x, y, x + 184, y + 86] });
  });
}
const numbered = (label, n, count) => Array.from({ length: count }, (_, i) => label + " - " + (n + i));
finishLine(31, 88, ["Silver Blast"]);
finishLine(31, 226, numbered("PVDF", 1, 3));
finishLine(31, 365, numbered("Anodize", 1, 4));
for (let i = 0; i < 3; i++) finishLine(31, 504 + i * 111, numbered("Wood", 1 + i * 4, 4));
finishLine(31, 866, ["Marble"]);
finishLine(51, 82, ["SS Glossy", "SS Mat"]);
finishLine(51, 193, ["Gold Matt", "Rose Gold Matt", "Zirconiujm Matt", "Bronze Matt"]);
finishLine(51, 305, ["Black Matte"]);
finishLine(51, 414, ["Gold Glossy", "Rose Gold Glossy", "Zirconium Glossy", "Bronze Glossy"]);
finishLine(51, 525, ["Black Glossy"]);
finishLine(51, 637, numbered("Wood", 101, 4));
finishLine(51, 748, ["Wood - 105"]);
finishLine(51, 859, ["Marble"]);

// Manually marked interior points from the rendered price sheets, in page
// coordinates. A valid crop must hit its own part and exclude every neighbour.
function mark(page, sku, x, y) {
  const row = core.find((r) => r.page === page && r.sku === sku);
  if (!row) throw Error("Missing annotation " + sku);
  row.point = [x, y];
}
for (let i = 1; i <= 10; i++) {
  const page = i + 2,
    prefix = "CBP " + String(i).padStart(2, "0") + " ";
  const positions = [
    [240, 440, 620, 792],
    [249, 437, 645, 815],
    [268, 542, 778],
    [274, 541, 794],
    [277, 542, 786],
    [300, 520, 710],
    [231, 423, 614, 804],
    [260, 534, 788],
    [270, 535, 786],
    [270, 532, 783],
  ][i - 1];
  mark(page, "CBP-" + String(i).padStart(2, "0"), 135, 716);
  const list = [
    "BRT",
    ...(i <= 2 ? ["Cover"] : i === 7 ? ["CV"] : []),
    "EC Bottom",
    i === 2 ? "Slotted" : "EC Slotted",
  ];
  list.forEach((s, j) =>
    mark(page, i === 9 && j === 0 ? "CBP 9 BRT" : prefix + s, positions[j], i <= 3 ? 884 : 902),
  );
}
mark(13, "CBRT-01", 800, 235);
mark(13, "CBRT-02", 800, 720);
for (let n = 1; n <= 14; n++) {
  const page = 14 + Math.floor((n - 1) / 5);
  const y = [201, 387, 562, 768, 939, 148, 343, 565, 765, 940, 133, 501, 713, 932][n - 1];
  const row = core.filter((r) => r.page === page && r.sku.split(" ")[0] === "CHR-" + n);
  row.forEach((r, j) => mark(page, r.sku, [323, 473, 611, 750, 905][j], y));
}
const spots = {
  17: [
    [125, 182],
    [110, 413],
    [620, 432],
    [110, 619],
    [590, 623],
    [88, 832],
  ],
  18: [
    [103, 83],
    [105, 298],
    [105, 465],
    [95, 650],
    [97, 844],
  ],
  19: [
    [107, 87],
    [109, 284],
    [630, 92],
    [128, 477],
    [570, 480],
    [90, 718],
    [574, 718],
    [90, 893],
    [575, 891],
  ],
  20: [
    [132, 92],
    [132, 290],
    [103, 511],
    [600, 510],
    [104, 694],
    [273, 694],
    [439, 694],
    [600, 694],
    [761, 694],
    [922, 694],
    [135, 880],
    [610, 880],
  ],
  21: [
    [108, 75],
    [591, 75],
    [133, 249],
    [143, 477],
    [853, 477],
    [137, 646],
    [500, 646],
    [850, 646],
    [112, 857],
    [359, 857],
    [616, 857],
    [857, 857],
  ],
  22: [[155, 100], ...[440, 587, 733, 886].flatMap((y) => [112, 315, 519, 713, 909].map((x) => [x, y]))],
};
for (const [page, points] of Object.entries(spots)) {
  const rows = core.filter((r) => r.page === Number(page));
  rows.forEach((r, i) => mark(r.page, r.sku, ...points[i]));
}

// Page 30 repeats each handrail as an installed view and a cross-section.
// Two rectangular profiles have a dash in the end-cap column.
for (const [row, size] of ["50", "65", "2525", "4040", "5050", "5530", "6845"].entries()) {
  for (const [column, prefix] of ["HR", "HC", "CC", "EC", "WC"].entries()) {
    if (column === 3 && (row === 2 || row === 3)) continue;
    aluminium.push({
      page: 30,
      attributes: { category: "Hardware" },
      sku: prefix + " " + size,
      name: ["Handrail", "Handrail Connector", "Corner Connector", "End Cap", "Wall Concealed"][column],
      point: [260 + column * 160, 130 + row * 125],
    });
  }
}
for (const [i, name] of [
  "Handrail Pipe",
  "Handrail Pipe",
  "Handrail Pipe",
  "Adjustable Band",
  "90 Degree Fix Band",
  "Customize Degree Fix Band",
  "Handrail Connector",
  "Handrail End Cap",
  "Wall Concealed",
  "Anchor - 1",
  "Anchor - 2",
].entries()) {
  aluminium.push({
    page: 50,
    attributes: {
      category: "Hardware",
      ...(i < 3 ? { dimensions: ["50.8mm, 42.4mm, 38.1mm", "38.1mm, 50.8mm", "40x40mm, 50x50mm"][i] } : {}),
    },
    name,
    point: i < 9 ? [[175, 510, 810][i % 3], [190, 425, 605][Math.floor(i / 3)]] : [i === 9 ? 400 : 610, 850],
  });
}
