export const productHexPattern = /^#[\da-f]{6}$/i;

export function readProductColour(attributes: unknown) {
  if (!attributes || typeof attributes !== "object") return { name: "", hex: "" };
  return {
    name: "colour" in attributes && typeof attributes.colour === "string" ? attributes.colour : "",
    hex: "colour_hex" in attributes && typeof attributes.colour_hex === "string" && productHexPattern.test(attributes.colour_hex)
      ? attributes.colour_hex.toUpperCase()
      : "",
  };
}
