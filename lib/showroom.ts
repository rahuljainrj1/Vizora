export const showroomTypes = ["Railing", "Kitchen", "Tiles", "Wardrobes", "Multi-category"] as const;

export function showroomOptions(current?: string | null) {
  return [...new Set([...showroomTypes, ...(current ? [current] : [])])]
    .map(value => ({ value, label: value }));
}

export function isRailingShowroom(category?: string | null) {
  return /\brailings?\b/i.test(category ?? "");
}

export function suggestedSpace(category?: string | null) {
  if (isRailingShowroom(category)) return "Balcony";
  if (category === "Wardrobes") return "Bedroom";
  if (category === "Tiles") return "Bathroom";
  return "Kitchen";
}
