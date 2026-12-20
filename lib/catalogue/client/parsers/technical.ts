import { type Context, type RecordInput, type Option, ordered, joined, key } from "../types";
import type { Box, Line } from "../pdf-reader";
import { price, rows } from "./table";

const code = /^[A-Z]{2,8}[- ]\d{1,6}(?:[A-Z]*)(?:\b|$)/;
function pricing(lines: Line[]) {
  const options: Option[] = [];
  const matrix = rows(lines);
  const headings = matrix.find(
    (row) => row.length === 2 && row.every((l) => /^(SSS\/PSS|SS|colou?rs?)$/i.test(l.text)),
  );
  if (headings) {
    const tiers = matrix.filter((row) => row.filter((l) => l.text.includes("₹")).length === 2);
    for (const row of tiers) {
      const size = joined(row).split("₹")[0].trim();
      row
        .filter((l) => l.text.includes("₹"))
        .forEach((l, i) => {
          const amount = price(l.text);
          if (amount.price && amount.currency)
            options.push({
              label: size + " " + headings[i].text,
              price: amount.price,
              currency: amount.currency,
            });
        });
    }
    if (options.length && options.length === tiers.length * 2)
      return {
        fields: { variants: options.map((o) => o.label + " INR " + o.price).join("\n") },
        options,
        warnings: [] as string[],
      };
  }
  const warnings: string[] = [];
  for (const row of rows(lines)) {
    const s = joined(row);
    if (!/[₹$€£]|\bINR\b/.test(s)) continue;
    const money = price(s);
    if (!money.price || !money.currency || (s.match(/[₹$€£]|\bINR\b/g) ?? []).length > 1) {
      warnings.push("Ambiguous price columns");
      continue;
    }
    const label = s
      .split(/[₹$€£]|\bINR\b/)[0]
      .trim()
      .replace(/:$/, "")
      .trim();
    options.push({ label, price: money.price, currency: money.currency, pricingUnit: money.pricingUnit });
  }
  if (options.length === 1 && !options[0].label) {
    const { price, currency, pricingUnit } = options[0];
    return { fields: { price, currency, pricingUnit }, warnings };
  }
  if (options.some((o) => !o.label)) warnings.push("Missing option label");
  return {
    fields: {
      variants:
        options
          .map((o) => [o.label, o.currency, o.price, o.pricingUnit].filter(Boolean).join(" "))
          .join("\n") || undefined,
    },
    options: options.filter((o) => o.label),
    warnings: [...new Set(warnings)],
  };
}
export function technical({ layout, index }: Context): RecordInput[] {
  const { page, lines, images, scan } = layout;
  if (lines.some((l) => /^(index|contents)$/i.test(l.text))) return [];
  const out: RecordInput[] = [];
  const labels = ordered(
    lines.filter(
      (l) =>
        code.test(l.text) &&
        !/^\w+ \d+ [a-z]/.test(l.text) &&
        !/^SS \d{3} [A-Z ]+$/.test(l.text) &&
        l.text.length < 48 &&
        !/₹/.test(l.text),
    ),
  );
  const spec = lines.filter((l) =>
    /suitable for|available finish|mounted|profile system|material\s*:|glass thickness|fitting system|glass height/i.test(
      l.text,
    ),
  );
  if (scan) {
    if ((!spec.length || !lines.some((l) => /glass thickness/i.test(l.text))) && !index && !layout.inset)
      return [];
    const header = (
      lines.find((l) => l.box[1] < 75 && l.box[0] < 150 && /\d/.test(l.text))?.text ?? ""
    ).replace(/^[|[:\s]+|^I\s+/g, "");
    const aligned = !!index && key(header) === key(index.sku);
    const repeated =
      !!header &&
      lines.filter((l) => key(l.text.replace(/^[|[:\s]+|^I\s+/g, "")) === key(header)).length >= 2;
    const confirmed = aligned || (!index && repeated);
    const sku = aligned ? index.sku : header.match(/^[A-Z]{1,8}[- ]?\d{1,8}(?:\s*\([A-Z]\))?/)?.[0];
    const name =
      spec
        .find((l) => /mounted|profile system|fitting system|bracket/i.test(l.text))
        ?.text.replace(/^[^a-zA-Z]+/, "") ?? index?.name;
    if (!name || (!sku && !index)) return [];
    const details = ordered(spec)
      .map((l) => l.text)
      .join("\n");
    const box: Box = [0, 0, 1000, 1000];
    const photo = layout.inset;
    return [
      {
        page,
        box,
        photo,
        method: "scan",
        verified: confirmed && !!photo,
        evidence: [header, details, aligned ? index.sku : ""].join("\n"),
        warnings: [
          ...(!confirmed ? ["Index and header need verification"] : []),
          ...(!photo ? ["Verify scanned image boundary"] : []),
        ],
        fields: {
          name,
          sku,
          category: "Hardware",
          specifications: details,
          finishOptions: details.match(/available finish\s*:\s*(.+)/i)?.[1],
          thickness: details.match(/(\d+(?:\.\d+)?\s*mm(?:\s*to\s*\d+(?:\.\d+)?\s*mm)?)\s*glass/i)?.[1],
        },
      },
    ];
  }
  if (!lines.some((l) => /₹|\bINR\b|specification|glass thickness/i.test(l.text))) return [];
  const mains = labels.filter(
    (l) =>
      l.box[0] < 125 &&
      /^[A-Z]{2,8}-\d+$/.test(l.text) &&
      lines.some(
        (t) => t.box[0] > 180 && Math.abs(t.box[1] - l.box[1]) < 11 && /profile|bracket|system/i.test(t.text),
      ) &&
      spec.length,
  );
  for (const main of mains) {
    const y = main.box[1],
      end = mains.find((l) => l.box[1] > y)?.box[1] ?? 1000;
    const children = labels.filter((l) => l.box[1] > y && l.box[1] < end && !mains.includes(l));
    const limit = Math.min(end, ...children.map((l) => l.box[1] - 4));
    const region = lines.filter((l) => l.box[1] >= y - 6 && l.box[1] < limit);
    const title = region.find(
      (l) => Math.abs(l.box[1] - y) < 11 && l.box[0] > 180 && /profile|bracket|system/i.test(l.text),
    )!;
    const evidence = rows(region).map(joined).join("\n");
    const priceAnchor = region.find((l) => l.text.includes("₹"));
    const { fields, options, warnings } = pricing(
      region.filter((l) => priceAnchor && (priceAnchor.box[0] < 500 ? l.box[0] < 340 : l.box[0] > 590)),
    );
    const pics = images.filter(([x, a, r, b]) => a >= y && b < limit && r - x > 140 && b - a > 90);
    let photo = pics.find(([x, , r]) => x < 160 && r - x < 370) ?? pics[0];
    // Some two-panel sheets draw the system beside the installed photograph
    // with vector paths. Retain the photograph as secondary evidence.
    if (
      mains.length > 1 &&
      photo &&
      photo[2] > 450 &&
      photo[2] < 635 &&
      photo[0] < 70 &&
      !region.some((l) => l.box[0] > photo[2] && l.box[1] > photo[1] && l.box[1] < photo[3])
    ) {
      photo = [photo[2] + 5, photo[1], 970, photo[3]];
    }
    const secondary = pics.find((p) => p !== photo);
    out.push({
      page,
      box: [0, y, 1000, limit],
      method: "technical",
      photo,
      secondary,
      options,
      warnings,
      verified: !!photo && !!options?.length,
      evidence,
      fields: {
        name: title.text,
        sku: main.text,
        category: "Hardware",
        technicalDescription: spec
          .filter((l) => region.includes(l))
          .map((l) => l.text)
          .join("\n"),
        thickness: evidence.match(/(\d+\s*mm)\s*glass/i)?.[1],
        finishOptions: evidence.match(/available finish\s*:\s*(.+)/i)?.[1],
        ...fields,
      },
    });
  }
  for (const label of labels) {
    if (mains.includes(label)) continue;
    const [x, y, r] = label.box,
      mid = (x + r) / 2;
    const same = labels.filter((l) => Math.abs(l.box[1] - y) < 18);
    const left = Math.max(0, mid - 120, ...same.filter((l) => l.box[2] < x).map((l) => (l.box[2] + x) / 2));
    const right = Math.min(
      1000,
      mid + 120,
      ...same.filter((l) => l.box[0] > r).map((l) => (l.box[0] + r) / 2),
    );
    const bottom = Math.min(
      1000,
      y + 80,
      ...labels.filter((l) => l.box[1] > y + 18 && l.box[0] > left && l.box[0] < right).map((l) => l.box[1]),
    );
    const region = lines.filter(
      (l) => l.box[1] >= y - 4 && l.box[1] < bottom && l.box[0] >= left && l.box[0] < right,
    );
    let photo: Box | undefined = images
      .filter(
        ([a, t, c, b]) =>
          b <= y + 14 &&
          b >= y - 62 &&
          y - t < 220 &&
          c - a < 260 &&
          b - t > 30 &&
          Math.abs((a + c) / 2 - mid) < 88,
      )
      .sort((a, b) => Math.abs(a[0] + a[2] - mid * 2) - Math.abs(b[0] + b[2] - mid * 2))[0];
    // Horizontal accessory rows often put pictures below prices. Column
    // centres define cell ownership even if the PDF uses several image layers.
    const shared =
      same.length >= 4 && lines.some((l) => l.box[1] > y && l.box[1] < y + 75 && /colou?r.*₹/i.test(l.text));
    const below =
      shared && lines.some((l) => Math.abs(y - l.box[1]) < 75 && l.box[1] > y && l.text === "RFT");
    const prices = region.filter((l) => l.text.includes("₹"));
    if (below) {
      const parts = images.filter(
        ([a, t, c, b]) =>
          t > y + 45 && t < y + 116 && b < y + 165 && Math.abs((a + c) / 2 - mid) < 64 && c - a < 170,
      );
      const next = Math.min(1000, ...labels.filter((l) => l.box[1] > y + 80).map((l) => l.box[1]));
      const lower = Math.min(y + 161, next - 18, 970);
      photo =
        lower > y + 105
          ? [Math.max(0, Math.round(mid - 63)), y + 75, Math.min(995, Math.round(mid + 63)), lower]
          : undefined;
      if (parts.length)
        photo = [
          Math.min(...parts.map((p) => p[0])),
          Math.min(...parts.map((p) => p[1])),
          Math.max(...parts.map((p) => p[2])),
          Math.max(...parts.map((p) => p[3])),
        ];
    }
    if (shared && !below && !photo) {
      const neighbours = images.filter(
        ([a, t, c, b]) => b < y + 12 && b > y - 48 && c - a < 220 && b - t > 35 && b - t < 105,
      );
      if (neighbours.length >= 2) {
        photo = [
          Math.max(0, Math.round(mid - 72)),
          Math.min(...neighbours.map((p) => p[1])),
          Math.min(995, Math.round(mid + 72)),
          y - 2,
        ];
      }
    }
    const family = label.text.match(/^[A-Z]{2,8}-\d+\b/)?.[0];
    const first = same.slice().sort((a,b)=>a.box[0]-b.box[0])[0];
    const parent = mains.filter((m) => m.box[1] < y).at(-1)?.text ??
      (family && first !== label && first.text.split(" ")[0]===family &&
       /bend|jointer|end cap|\bWC\b|\bEC\b|\(\d+º\)/i.test(label.text) ? first.text : undefined);
    const inherited: Line[] = [];
    if (shared && prices.length >= 2)
      for (const l of region.filter((l) => /^₹/.test(l.text))) {
        const anchor = lines.find(
          (t) =>
            t.box[0] < left && Math.abs(t.box[1] - l.box[1]) < 4 && /^(?:SS|.*colou?r) *:.*₹/i.test(t.text),
        );
        if (anchor)
          inherited.push({
            ...anchor,
            box: [anchor.box[0], l.box[1], anchor.box[2], l.box[3]],
            text: anchor.text.split("₹")[0].trim(),
          });
      }
    const { fields, options, warnings } = pricing([
      ...region.filter(
        (l) =>
          (!shared || l.text !== "RFT" || !inherited.length) &&
          !(l.box[0] > 930 && l.box[1] > 950 && /^\d+$/.test(l.text)),
      ),
      ...inherited,
    ]);
    const heading = lines
      .filter(
        (l) =>
          /^specification$/i.test(l.text) &&
          l.box[0] > mid + 40 &&
          l.box[0] < mid + 230 &&
          l.box[1] > y - 140 &&
          l.box[1] < y + 10,
      )
      .sort((a, b) => Math.abs(a.box[1] - y + 55) - Math.abs(b.box[1] - y + 55))[0];
    const details = heading
      ? ordered(
          lines.filter(
            (l) =>
              l.box[0] >= heading.box[0] - 5 &&
              l.box[0] < heading.box[0] + 40 &&
              l.box[1] > heading.box[1] &&
              l.box[1] < heading.box[1] + 79,
          ),
        )
      : [];
    const specification = joined(details);
    const description = region.find(
      (l) =>
        l !== label &&
        /^[A-Za-z ]{6}/.test(l.text) &&
        !l.text.includes("₹") &&
        !/^(colours|finish|rose gold)/i.test(l.text),
    )?.text;
    const evidence = [...rows([...region, ...inherited]).map(joined), specification]
      .filter(Boolean)
      .join("\n");
    // A standalone price block can sit between a part and an installation view.
    const side =
      !photo &&
      same.length === 1 &&
      prices.length >= 2 &&
      description &&
      images.some(([a, t, , b]) => a >= right && a - right < 60 && t < y && b >= bottom)
        ? images.filter(
            ([a, t, c, b]) =>
              c <= left && left - c < 45 && c - a < 280 && t <= y && b >= bottom - 5 && b - t < 200,
          )
        : [];
    if (side.length === 1) photo = side[0];
    const aligned =
      photo && (side.length === 1 || Math.abs((photo[0] + photo[2]) / 2 - mid) < 66) && prices.length > 0;
    const consistent =
      !!(side.length === 1 || parent || shared || details.length || same.length >= 2) &&
      !!(fields.price || options?.length);
    const relative = below && prices.length === 1 && fields.price;
    if (relative && region.some((l) => l.text === "RFT")) fields.pricingUnit = "RFT";
    out.push({
      page,
      box: [
        Math.floor(Math.min(left, photo?.[0] ?? left)),
        Math.min(y, photo?.[1] ?? y),
        Math.ceil(right),
        Math.max(bottom, photo?.[3] ?? bottom),
      ],
      photo,
      parent,
      method: "component",
      verified: !!aligned && consistent,
      options,
      warnings,
      evidence,
      fields: {
        sku: label.text,
        name: description ?? label.text,
        category: "Hardware",
        specifications: evidence,
        dimensions: region.find((l) => /^\d+\s*x\s*\d+$/i.test(l.text))?.text,
        material: details.find((l) => /stainless steel|brass/i.test(l.text))?.text,
        finish: details
          .find((l) => /^finish\s*:/i.test(l.text))
          ?.text.split(":")[1]
          ?.trim(),
        ...fields,
      },
    });
  }
  return out;
}
