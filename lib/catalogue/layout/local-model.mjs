export function createLocalModel() {
  return {
    async health() { return { available: false, reason: "No local model adapter configured." }; },
    async classifyPage() { return null; },
    async disambiguateLabel() { return null; },
  };
}

export function verbatimOnPage(value, pageTexts) {
  if (typeof value !== "string" || !value.trim()) return false;
  const normalize = input => input.replace(/\s+/g, " ").trim().toLocaleLowerCase();
  const target = normalize(value);
  return pageTexts.some(text => normalize(text).includes(target));
}
