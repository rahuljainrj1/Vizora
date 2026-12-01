import type { ComponentType, ReactNode } from "react";

/* ---------- data ---------- */

const workflow = [
  {
    id: "compare",
    name: "Put the options in front of them together",
    body: "Filter by colour, type and finish, and pull what you're discussing into one selection. The conversation stays on the customer's choice, not on finding the next catalogue.",
  },
  {
    id: "select",
    name: "Pin down exactly what gets quoted",
    body: "Mark the products the customer wants priced. Options, SKUs and notes stay together, so your quote is built from what was chosen, not from memory.",
  },
  {
    id: "share",
    name: "When they say 'let me think', the sale doesn't go quiet",
    body: "Send the selection as one link. They review it at home with whoever else decides, and you can see what was discussed when they come back.",
  },
] as const;

/* ---------- building blocks ---------- */

function Pane({ label, tone, children }: { label: string; tone: "today" | "vizora"; children: ReactNode }) {
  const isToday = tone === "today";
  return (
    <div
      className={`rounded-lg p-3 ${
        isToday ? "border border-dashed border-hairline bg-surface-card/60" : "border border-hairline bg-surface-card"
      }`}
    >
      <p
        className={`mb-2 text-[10px] font-semibold uppercase tracking-wider ${
          isToday ? "text-muted" : "text-[var(--accent-hover)]"
        }`}
      >
        {label}
      </p>
      {children}
    </div>
  );
}

function Swatch({ color, className = "" }: { color: string; className?: string }) {
  return <span className={`block rounded-md ${className}`} style={{ background: color }} />;
}

function Chip({ children, active = false }: { children: ReactNode; active?: boolean }) {
  return (
    <span
      className={`rounded-full border px-2 py-0.5 text-[11px] ${
        active ? "border-[var(--accent-hover)] text-[var(--accent-hover)]" : "border-hairline text-body"
      }`}
    >
      {children}
    </span>
  );
}

/* ---------- scenes ---------- */

function CompareScene() {
  const shelf = [
  { t: "Laminates", c: "#8b6f5a", w: "w-6", h: "h-24" },
  { t: "Hardware Vol. 3", c: "#4f6b7a", w: "w-5", h: "h-20" },
  { t: "Fabrics", c: "#7a5a6b", w: "w-7", h: "h-[104px]" },
  { t: "Tiles", c: "#6b7a5a", w: "w-5", h: "h-[88px]" },
  { t: "Veneer", c: "#a1844f", w: "w-6", h: "h-[100px]" },
  { t: "Finishes", c: "#5c6a8a", w: "w-5", h: "h-20" },
  { t: "Stone", c: "#7a6f66", w: "w-6", h: "h-24" },
];
  const grid = ["#8c8c8c", "#a9a39a", "#6e6a66", "#b7b2ab", "#5d5a57", "#9a968f", "#c4bfb8", "#7b7772"];
  return (
    <div className="space-y-2">
     <Pane label="Today" tone="today">
  {/* books standing on a shelf */}
  <div className="flex items-end gap-0.5 border-b-4 border-[#c9b79c] pb-px">
    {shelf.map((b) => (
      <div
        key={b.t}
        className={`${b.w} ${b.h} relative flex shrink-0 items-center justify-center rounded-t-[3px] shadow-sm`}
        style={{ background: b.c }}
      >
        {/* decorative bands near the top and bottom of the spine */}
        <span className="absolute inset-x-0 top-2 h-px bg-white/40" />
        <span className="absolute inset-x-0 top-3 h-px bg-white/25" />
        <span className="absolute inset-x-0 bottom-2 h-px bg-white/40" />
        <span
          className="text-[8px] font-medium tracking-wide text-white/90"
          style={{ writingMode: "vertical-rl" }}
        >
          {b.t}
        </span>
      </div>
    ))}
    {/* one pulled out and leaning, as if someone is mid-search */}
    <div
      className="h-24 w-5 origin-bottom-left shrink-0 rotate-[14deg] rounded-t-[3px] shadow-md"
      style={{ background: "#9a5a4a" }}
    />
  </div>
</Pane>
      <Pane label="With Vizora" tone="vizora">
        <div className="mb-2 flex flex-wrap gap-1.5">
          <Chip active>Grey</Chip>
          <Chip active>Matte</Chip>
          <Chip>Laminate</Chip>
          <Chip>+ Filter</Chip>
        </div>
        <div className="grid grid-cols-4 gap-1.5">
          {grid.map((c, i) => (
            <Swatch key={i} color={c} className="aspect-square" />
          ))}
        </div>
        <p className="mt-2 text-[11px] text-muted">8 of 412 match</p>
      </Pane>
    </div>
  );
}

function SelectScene() {
  const notes = ["p.142", "p.87 – grey?", "p.211", "p.64 (or 65)"];
  const rows = [
    { c: "#6e6a66", n: "Slate Matte", sku: "LM-2041", note: "Kitchen base" },
    { c: "#a07b56", n: "Walnut Satin", sku: "LM-1180", note: "Wardrobe" },
    { c: "#b7b2ab", n: "Ash Grey", sku: "LM-2077", note: "Backup" },
  ];
  return (
    <div className="space-y-2">
      <Pane label="Today" tone="today">
        <div className="flex flex-wrap gap-1.5">
          {notes.map((n, i) => (
            <span
              key={n}
              className={`rounded-sm bg-yellow-200/90 px-2 py-1 text-[10px] font-medium text-yellow-950 shadow-sm ${
                i % 2 ? "rotate-2" : "-rotate-2"
              }`}
            >
              {n}
            </span>
          ))}
        </div>
      </Pane>
      <Pane label="With Vizora" tone="vizora">
        <ul className="space-y-1.5">
          {rows.map((r, i) => (
            <li key={r.sku} className="flex items-center gap-2 rounded-md border border-hairline px-2 py-1.5">
              <Swatch color={r.c} className="h-6 w-6 shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[11px] font-semibold text-ink">{r.n}</p>
                <p className="truncate text-[10px] text-muted">
                  {r.sku} · {r.note}
                </p>
              </div>
              <span
                className={`rounded px-1.5 py-0.5 text-[10px] font-medium ${
                  i < 2 ? "bg-[var(--accent-hover)] text-white" : "border border-hairline text-muted"
                }`}
              >
                {i < 2 ? "To quote" : "Hold"}
              </span>
            </li>
          ))}
        </ul>
      </Pane>
    </div>
  );
}

function ShareScene() {
  return (
    <div className="space-y-2">
      <Pane label="Today" tone="today">
        <div className="space-y-1.5 text-[11px]">
          <div className="flex gap-1">
            {["#8c8c8c", "#a07b56", "#6e6a66", "#b7b2ab"].map((c, i) => (
              <Swatch key={i} color={c} className="h-8 w-8" />
            ))}
            <span className="self-end text-[10px] text-muted">+ 36 photos</span>
          </div>
          <p className="w-fit rounded-lg rounded-tl-none bg-surface-soft px-2 py-1 text-body">which one was the grey??</p>
        </div>
      </Pane>
      <Pane label="With Vizora" tone="vizora">
        <div className="flex items-center justify-between rounded-md border border-hairline px-2 py-1.5">
          <div className="min-w-0">
            <p className="truncate text-[11px] font-semibold text-ink">Kitchen & wardrobe selection</p>
            <p className="text-[10px] text-muted">3 options · notes included</p>
          </div>
          <span className="shrink-0 rounded bg-[var(--accent-hover)] px-2 py-1 text-[10px] font-medium text-white">
            Share link
          </span>
        </div>
        <p className="mt-2 text-[11px] text-muted">Customer opened it · 2 items discussed</p>
      </Pane>
    </div>
  );
}

const scenes: Record<(typeof workflow)[number]["id"], ComponentType> = {
  compare: CompareScene,
  select: SelectScene,
  share: ShareScene,
};

/* ---------- exported section ---------- */

type HowItWorksProps = {
  /** Page wrapper classes (your `container` const). */
  containerClassName?: string;
  /** Heading classes (your `styles.display`). */
  headingClassName?: string;
};

export default function HowItWorks({
  containerClassName = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8",
  headingClassName = "text-3xl font-semibold tracking-tight text-ink sm:text-4xl",
}: HowItWorksProps) {
  return (
    <section
      id="how-it-works"
      aria-labelledby="workflow-title"
      className={`${containerClassName} scroll-mt-6 py-12 sm:py-16 lg:py-20`}
    >
      <h2 id="workflow-title" className={headingClassName}>
        The customer leaves your showroom. The sale shouldn&apos;t leave with them.
      </h2>
      <p className="mt-3 max-w-2xl text-base leading-7 text-body">
        Most of the work happens around the visit: finding the right option, remembering what was chosen, and
        getting everyone to agree. Vizora keeps it in one place.
      </p>

      <ol className="mt-8 grid gap-4 md:grid-cols-3 lg:gap-5">
        {workflow.map(({ id, name, body }, index) => {
          const Scene = scenes[id];
          return (
            <li key={id} className="flex min-w-0 flex-col rounded-xl border border-hairline bg-surface-soft p-3 sm:p-4">
              <div aria-hidden="true">
                <Scene />
              </div>
              <div className="px-1 pt-4 pb-2">
                <h3 className="flex items-baseline gap-2.5 text-base font-semibold text-ink">
                  <span className="font-mono text-sm tabular-nums text-[var(--accent-hover)]" aria-hidden="true">
                    0{index + 1}
                  </span>
                  {name}
                </h3>
                <p className="mt-2 text-sm leading-6 text-body">{body}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}