import {
  backsplashFinishes, cabinetFinishes, floorFinishes, worktopFinishes,
} from "@/lib/product-assets/materials";
import type { KitchenDesign } from "./designs";

export function KitchenThumbnail({ design }: { design: KitchenDesign }) {
  const finishes = [
    ["cabinet", cabinetFinishes[design.cabinet]], ["worktop", worktopFinishes[design.worktop]],
    ["backsplash", backsplashFinishes[design.backsplash]], ["floor", floorFinishes[design.floor]],
  ] as const;

  return (
    <div aria-hidden="true" className="grid h-32 grid-cols-[2fr_1fr_1fr_1fr] gap-px bg-hairline">
      {finishes.map(([surface, finish]) => (
        <div key={surface} className="bg-surface-elevated bg-cover bg-center"
          style={{ backgroundImage: design.catalogue?.[surface] ? undefined : `url("${finish.maps.albedo}")`, backgroundColor: finish.tint, backgroundBlendMode: finish.tint ? "multiply" : undefined }} />
      ))}
    </div>
  );
}
