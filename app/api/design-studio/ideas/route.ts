import { requireVendor } from "@/lib/supabase/auth";
import { fail, ok, parseRouteError } from "@/lib/api";
import { catalog, decode, price } from "@/components/design-studio/v2/catalog";
import { palettes, propose } from "@/components/design-studio/v2/ideas";
import { z } from "zod";

export async function POST(request: Request) {
  try {
    await requireVendor();
  } catch (error) {
    return parseRouteError(error);
  }
  const key = process.env.OPENAI_API_KEY;
  if (!key) return fail("AI design is unavailable.", 503);
  try {
    const body = await request.json();
    const style = z.int().min(0).max(3).parse(body.style);
    const project = decode(JSON.stringify(body.project));
    const items = catalog(project.space).map((p, i) => ({
      item: p.name,
      size: p.size,
      options: p.options.map((m, j) => ({
        label: m.label,
        cost: price(p, [
          j,
          ...project.items[i].slice(1),
        ] as (typeof project.items)[number]),
      })),
    }));
    const res = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + key,
        "Content-Type": "application/json",
      },
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(45000)]),
      body: JSON.stringify({
        model: process.env.OPENAI_VISION_MODEL || "gpt-5-mini",
        store: false,
        reasoning: { effort: "low" },
        max_output_tokens: 3000,
        instructions:
          "Coordinate compatible surfaces and matching railing sections as an interior designer. Pick a zero-based option index for every item in order within the INR budget. Do not change structural geometry.",
        input: JSON.stringify({
          space: project.space?.type ?? "Kitchen",
          dimensions: project.space?.room,
          style: palettes[style],
          budget: project.budget,
          items,
        }),
        text: {
          format: {
            type: "json_schema",
            name: "palette",
            strict: true,
            schema: {
              type: "object",
              additionalProperties: false,
              properties: {
                choices: {
                  type: "array",
                  items: { type: "integer", minimum: 0, maximum: 4 },
                },
              },
              required: ["choices"],
            },
          },
        },
      }),
    });
    if (!res.ok) return fail("Design service unavailable", 502);
    const result = await res.json();
    const raw = result.output?.find(
      (o: { type: string }) => o.type === "message",
    )?.content?.[0]?.text;
    const choices = z
      .array(z.int().min(0).max(4))
      .length(items.length)
      .parse(JSON.parse(raw).choices);
    return ok(propose(project, style, choices).items);
  } catch {
    return fail("Unable to generate this palette.", 422);
  }
}
