import type { CSSProperties } from "react";
import { cabinetFinishes, floorFinishes, layouts, worktopFinishes, type KitchenDesign } from "./designs";
import styles from "./kitchen-scene.module.css";

type Dimensions = [width: number, height: number, depth: number];

function Box({
  at: [x, y, z],
  size: [width, height, depth],
  color,
  cabinet,
}: {
  at: [x: number, y: number, z: number];
  size: Dimensions;
  color: string;
  cabinet?: boolean;
}) {
  return (
    <div
      className={styles.box}
      style={{
        "--x": x, "--y": -y, "--z": z,
        "--width": width, "--height": height, "--depth": depth, "--finish": color,
      } as CSSProperties}
    >
      <div className={styles.front}>{cabinet && <span className={styles.handle} />}</div>
      <div className={styles.back} />
      <div className={styles.left} />
      <div className={styles.right} />
      <div className={styles.top} />
      <div className={styles.bottom} />
    </div>
  );
}

export function KitchenScene({
  design,
  angle = -28,
  thumbnail = false,
}: {
  design: KitchenDesign;
  angle?: number;
  thumbnail?: boolean;
}) {
  const cabinet = cabinetFinishes[design.cabinet];
  const worktop = worktopFinishes[design.worktop];
  const floor = floorFinishes[design.floor];

  return (
    <div
      className={`${styles.viewport} ${thumbnail ? styles.thumbnail : ""}`}
      aria-hidden={thumbnail || undefined}
      role={thumbnail ? undefined : "img"}
      aria-label={thumbnail ? undefined : `${layouts[design.layout]} kitchen with ${cabinet.label} cabinets, ${worktop.label} worktops, and ${floor.label} flooring`}
    >
      <div className={styles.scene} style={{ "--angle": `${angle}deg` } as CSSProperties}>
        <Box at={[0, -5, 0]} size={[480, 10, 345]} color={floor.color} />
        <Box at={[0, 108, -172]} size={[480, 216, 12]} color="#e9e2d6" />
        <Box at={[0, 118, -164]} size={[448, 54, 4]} color="#d8cfc3" />
        {[-184, -110, -36, 38, 112, 186].map((x) => (
          <Box key={x} at={[x, 42, -127]} size={[72, 78, 76]} color={cabinet.color} cabinet />
        ))}
        <Box at={[1, 86, -126]} size={[448, 10, 84]} color={worktop.color} />
        {[-149, -75, 75, 149].map((x) => (
          <Box key={x} at={[x, 179, -147]} size={[72, 62, 36]} color={cabinet.color} cabinet />
        ))}
        <Box at={[0, 161, -145]} size={[62, 14, 40]} color="#a4a6a4" />
        <Box at={[0, 92, -125]} size={[55, 2, 42]} color="#434747" />
        {design.layout === "corner" && (
          <>
            <Box at={[185, 42, -55]} size={[74, 78, 70]} color={cabinet.color} cabinet />
            <Box at={[185, 42, 17]} size={[74, 78, 72]} color={cabinet.color} cabinet />
            <Box at={[185, 86, -16]} size={[82, 10, 136]} color={worktop.color} />
          </>
        )}
        {design.layout === "island" && (
          <>
            {[-67, 0, 67].map((x) => (
              <Box key={x} at={[x, 42, 67]} size={[65, 78, 82]} color={cabinet.color} cabinet />
            ))}
            <Box at={[0, 86, 70]} size={[216, 10, 100]} color={worktop.color} />
          </>
        )}
      </div>
    </div>
  );
}
