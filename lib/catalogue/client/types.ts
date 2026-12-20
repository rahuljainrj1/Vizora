import type { Box, Layout, Line } from "./pdf-reader";
import type { Fields } from "../types";
export type Option = { label: string; price: string; currency: string; pricingUnit?: string };
export type RecordInput = {
  page: number;
  box: Box;
  photo?: Box;
  secondary?: Box;
  texture?: boolean;
  fields: Partial<Fields>;
  method: string;
  evidence: string;
  parent?: string;
  options?: Option[];
  warnings?: string[];
  verified?: boolean;
};
export type Result = RecordInput & {
  score: number;
  eligible: boolean;
  warnings: string[];
  scores: Record<string, number>;
};
export type Context = {
  layout: Layout;
  header: string[];
  index?: { sku: string; name: string; page: number; raw?: string };
  repeated: Set<string>;
};
export type PageResult = {
  page: number;
  records: Result[];
  issues: string[];
  preview?: Blob;
  images: Blob[][];
};
export function ordered(lines: Line[]) {
  return [...lines].sort((a, b) =>
    Math.abs(a.box[1] - b.box[1]) < 4 ? a.box[0] - b.box[0] : a.box[1] - b.box[1],
  );
}
export const inside = (l: Line, [x, y, r, b]: Box) =>
  l.box[0] >= x - 2 && l.box[0] < r && l.box[1] >= y - 2 && l.box[1] < b;
export const joined = (lines: Line[]) =>
  ordered(lines)
    .map((l) => l.text)
    .join(" ");
export const key = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
