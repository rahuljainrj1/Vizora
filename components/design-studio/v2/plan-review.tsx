import { footprint } from "../../../lib/kitchen-rendering/footprint";
import type { Space } from "../../../lib/kitchen-rendering/space";
import styles from "./showroom.module.css";

export function PlanReview({
  space,
  update,
  preview,
}: {
  space: Space;
  update: (s: Space) => void;
  preview?: Space;
}) {
  const { room, edges } = space;
  const { width: w, depth: d } = preview?.room ?? room;
  const { strips, runs, area } = footprint(preview?.room ?? room);
  const scale = Math.max(w, d);
  const selected = runs.filter((r) => edges.some((e) => e === r.edge));
  return (
    <>
      <svg
        role="img"
        aria-label="Plan from above, front at bottom, selected railing edges highlighted"
        className={styles.floorPlan}
        viewBox={[
          -w / 2 - scale * 0.04,
          -d / 2 - scale * 0.04,
          w + 0.08 * scale,
          d + 0.08 * scale,
        ].join(" ")}
      >
        {strips.map((p, i) => (
          <rect
            key={i}
            x={p.x - p.width / 2}
            y={p.z - p.depth / 2}
            width={p.width}
            height={p.depth}
            fill="currentColor"
            opacity=".08"
          />
        ))}
        {preview?.room.parts.map((p, i) => (
          <rect
            key={i}
            x={p.x - p.width / 2}
            y={p.z - p.depth / 2}
            width={p.width}
            height={p.depth}
            fill="currentColor"
            opacity={
              p.kind === "wall" ? 0.65 : p.kind === "window" ? 0.15 : 0.3
            }
          />
        ))}
        {preview?.doors?.map((p, i) => (
          <rect
            key={"door" + i}
            x={p.x - p.width / 2}
            y={p.z - p.depth / 2}
            width={p.width}
            height={p.depth}
            fill="none"
            stroke="currentColor"
            strokeWidth={scale * 0.008}
            strokeDasharray={scale * 0.015}
          >
            <title>Doorway {i + 1}</title>
          </rect>
        ))}
        {runs.map((r) => {
          const a = r.horizontal ? r.length / 2 : 0,
            b = r.horizontal ? 0 : r.length / 2;
          const active = selected.includes(r);
          return (
            <line
              key={r.edge}
              x1={r.x - a}
              x2={r.x + a}
              y1={r.z - b}
              y2={r.z + b}
              stroke={active ? "var(--primary)" : "currentColor"}
              strokeWidth={scale * (active ? 0.014 : 0.004)}
            >
              <title>
                {r.edge} · {r.length.toFixed(2)} m
              </title>
            </line>
          );
        })}
      </svg>
      {preview ? (
        <p aria-live="polite">
          Front at bottom · {area.toFixed(2)} m²
          {selected.length > 0 &&
            " · " +
              selected.reduce((sum, r) => sum + r.length, 0).toFixed(2) +
              " m of railing"}
        </p>
      ) : (
        <p role="alert">
          Check dimensions and cutouts. Leave at least 0.35 m on each segment
          and keep all room parts on the floor.
        </p>
      )}
      {["Balcony", "Terrace"].includes(space.type) &&
        (["left", "right"] as const).map((side) => (
          <div key={side} className="grid gap-2">
            <label className="flex items-center gap-2">
              <input
                type="checkbox"
                checked={!!room[side]}
                onChange={(e) => {
                  const on = e.target.checked;
                  update({
                    ...space,
                    room: {
                      ...room,
                      [side]: on ? { width: 0.6, depth: 0.6 } : null,
                    },
                    edges: on
                      ? edges
                      : edges.filter(
                          (edge) => !edge.toLowerCase().startsWith(side + " "),
                        ),
                  });
                }}
              />
              Remove front {side} corner
            </label>
            {room[side] && (
              <div className="grid grid-cols-2 gap-2">
                {(["width", "depth"] as const).map((axis) => (
                  <label key={axis}>
                    Cut {axis} (m)
                    <input
                      className={styles.entry}
                      type="number"
                      min=".35"
                      step=".01"
                      value={room[side]?.[axis] || ""}
                      onChange={(e) =>
                        update({
                          ...space,
                          room: {
                            ...room,
                            [side]: { ...room[side]!, [axis]: +e.target.value },
                          },
                        })
                      }
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        ))}
      <details>
        <summary className="cursor-pointer">
          Edit room parts and doorways
        </summary>
        {room.parts.map((part, i) => (
          <details key={i}>
            <summary className="cursor-pointer">
              {part.kind} {i + 1}
            </summary>
            <div className="grid grid-cols-2 gap-2">
              {(["x", "z", "y", "width", "depth", "height"] as const).map(
                (k) => (
                  <label key={k}>
                    {
                      {
                        x: "Centre X",
                        z: "Centre Z",
                        y: "Sill / base",
                        width: "Width",
                        depth: "Depth",
                        height: "Height",
                      }[k]
                    }{" "}
                    (m)
                    <input
                      type="number"
                      className={styles.entry}
                      step=".01"
                      value={part[k]}
                      onChange={(e) =>
                        update({
                          ...space,
                          room: {
                            ...room,
                            parts: room.parts.map((p, j) =>
                              i === j ? { ...p, [k]: +e.target.value } : p,
                            ),
                          },
                        })
                      }
                    />
                  </label>
                ),
              )}
            </div>
          </details>
        ))}
        {(space.doors ?? []).map((door, i) => (
          <details key={"door" + i}>
            <summary className="cursor-pointer">Doorway {i + 1}</summary>
            <div className="grid grid-cols-2 gap-2">
              {(["x", "z", "width", "depth", "height"] as const).map((k) => (
                <label key={k}>
                  {k} (m)
                  <input
                    className={styles.entry}
                    type="number"
                    step=".01"
                    value={door[k]}
                    onChange={(e) =>
                      update({
                        ...space,
                        doors: space.doors?.map((d, j) =>
                          j === i ? { ...d, [k]: +e.target.value } : d,
                        ),
                      })
                    }
                  />
                </label>
              ))}
            </div>
            <button
              className="vizora-touch underline"
              onClick={() =>
                update({
                  ...space,
                  doors: space.doors?.filter((_, j) => i !== j),
                })
              }
            >
              Remove doorway {i + 1}
            </button>
          </details>
        ))}
        {(space.doors?.length ?? 0) < 16 && (
          <button
            className="vizora-touch underline"
            onClick={() =>
              update({
                ...space,
                doors: [
                  ...(space.doors ?? []),
                  {
                    x: 0,
                    z: -room.depth / 2 + 0.05,
                    width: 0.9,
                    depth: 0.1,
                    height: 2,
                  },
                ],
              })
            }
          >
            Mark doorway
          </button>
        )}
        <p>
          Doorways mark clear space in an existing gap. Adjust adjoining walls
          separately.
        </p>
        <p>
          Coordinates use the original room centre. Positive X is right and
          positive Z is front. Overall size changes scale these values.
        </p>
      </details>
    </>
  );
}
