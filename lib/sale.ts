export const currencies = ["INR", "USD", "GBP", "EUR"] as const;
export const lossReasons = ["Price", "Availability", "Delivery time", "Bought elsewhere", "Project paused", "No response", "Other"] as const;
export type Sale =
  | { result: "won"; closedAt: string; amount: string; currency: typeof currencies[number] }
  | { result: "lost"; closedAt: string; reason: typeof lossReasons[number] };

export function normalizeAmount(input: string) {
  if (!/^\d{1,12}(?:\.\d{1,2})?$/.test(input)) return null;
  const [whole, fraction = ""] = input.split(".");
  const value = Number(whole) + "." + fraction.padEnd(2, "0");
  return value === "0.00" ? null : value;
}
