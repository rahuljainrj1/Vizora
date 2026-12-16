import { grid } from "./parsers/grid";
import { editorial } from "./parsers/editorial";
import { technical } from "./parsers/technical";
import { table } from "./parsers/table";
import type { Context } from "./types";

export function detect(ctx: Context) {
  const { layout } = ctx;
  layout.images = [...new Map(layout.images.map((b) => [b.join(), b])).values()];
  if (layout.scan) return technical(ctx);
  const cards = grid(ctx),
    tables = table(ctx);
  const used = new Set([...cards, ...tables].map((r) => r.fields.sku).filter(Boolean));
  return [...cards, ...tables, ...technical(ctx).filter((r) => !used.has(r.fields.sku)), ...editorial(ctx)];
}
