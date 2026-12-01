import { ArrowDown, Check, Clock, MessageCircle, RotateCcw, X } from "lucide-react";

// Uses your existing `container` and `styles` from the page. Copy is illustrative, with no invented stats.

const leaks = [
  {
    icon: RotateCcw,
    title: "Wrong item quoted",
    without: "The customer said “the olive one” in the showroom. Three days later you quote from memory.",
    withVizora: "The quote starts from the exact item they marked, SKU included.",
  },
  {
    icon: Clock,
    title: "Slow follow-up",
    without: "Details are scattered across photos, notes and chats, so rebuilding them takes an hour.",
    withVizora: "One shared selection. Open it, price it, send it back.",
  },
  {
    icon: MessageCircle,
    title: "Customer goes quiet",
    without: "They compare you with another showroom while waiting, and nothing keeps your options in front of them.",
    withVizora: "They keep a live link to your options and can change a choice without calling you.",
  },
];

const scatteredMessages = [
  { from: "Customer", text: "which one did we like for the pantry?" },
  { from: "You", text: "Olive? or Sage? checking my photos" },
  { from: "Customer", text: "send the oak ones again pls" },
];

type CostOfLostDetailsProps = {
  /** Page wrapper classes (your `container` const). */
  container?: string;
  /** Heading classes (your `styles.display`). */
  headingClassName?: string;
};

export default function CostOfLostDetails({
  container = "mx-auto w-full max-w-6xl px-4 sm:px-6 lg:px-8",
  headingClassName = "text-3xl font-semibold tracking-tight text-ink sm:text-4xl",
}: CostOfLostDetailsProps){
  return (
    <section aria-labelledby="comparison-title" className="border-y border-hairline bg-surface-card">
      <div className={`${container} py-12 sm:py-16`}>
        <div className="max-w-2xl">
          <h2 id="comparison-title" className={headingClassName}>
            The sale rarely dies in the showroom. It leaks out afterwards.
          </h2>
          <p className="mt-3 text-body">
            A customer chooses finishes on Saturday and asks for a quote on Wednesday. Every detail you
            have to rebuild in between is a chance to quote the wrong thing or lose the job.
          </p>
        </div>

        {/* Same customer, two follow-ups */}
        <div className="mt-8 grid gap-4 lg:grid-cols-2">
          <article className="rounded-xl border border-hairline bg-surface-soft p-4 sm:p-5" aria-label="Follow-up without Vizora">
            <p className="flex items-center gap-2 text-sm font-medium text-body">
              <X size={16} aria-hidden="true" /> Without Vizora · Wednesday
            </p>
            <ul className="mt-4 space-y-2">
              {scatteredMessages.map((m) => (
                <li
                  key={m.text}
                  className={`max-w-[85%] rounded-lg px-3 py-2 text-sm ${
                    m.from === "You" ? "ml-auto bg-surface-card text-body" : "border border-hairline text-body"
                  }`}
                >
                  <span className="block text-xs opacity-70">{m.from}</span>
                  {m.text}
                </li>
              ))}
            </ul>
            <p className="mt-4 border-t border-hairline pt-3 text-sm text-body">
              Choices live in memory, photos and chat. The quote is only as accurate as your recall.
            </p>
          </article>

          <article
            className="rounded-xl border border-hairline-strong bg-[var(--accent-soft)] p-4 sm:p-5"
            aria-label="Follow-up with Vizora"
          >
            <p className="flex items-center gap-2 text-sm font-medium text-[var(--accent-hover)]">
              <Check size={16} aria-hidden="true" /> With Vizora · Wednesday
            </p>
            <div className="mt-4 rounded-lg border border-hairline bg-surface-soft p-3">
              <p className="text-xs text-body">Customer selection · Pantry</p>
              <p className="mt-1 font-medium text-ink">Olive Shaker</p>
              <p className="text-sm text-body">SKU CAB-214 · Marked by customer</p>
              <span className="mt-3 inline-flex rounded-full bg-[var(--accent-soft)] px-3 py-1 text-xs font-medium text-[var(--accent-hover)]">
                Ready to price
              </span>
            </div>
            <p className="mt-4 border-t border-hairline pt-3 text-sm font-medium text-ink">
              Nothing to reconstruct. You quote what they actually chose.
            </p>
          </article>
        </div>

        {/* Consequences, not features */}
        <table className="mt-6 w-full table-fixed overflow-hidden rounded-xl bg-surface-soft text-left text-sm leading-5">
          <caption className="sr-only">What each lost detail costs, with and without Vizora</caption>
          <thead>
            <tr>
              <th scope="col" className="w-[24%] border-b border-hairline px-3 py-3 text-body sm:px-4">The leak</th>
              <th scope="col" className="border-b border-hairline px-3 py-3 text-body sm:px-4">Without Vizora</th>
              <th scope="col" className="border-b border-hairline bg-[var(--accent-soft)] px-3 py-3 text-[var(--accent-hover)] sm:px-4">
                With Vizora
              </th>
            </tr>
          </thead>
          <tbody>
            {leaks.map(({ icon: Icon, title, without, withVizora }) => (
              <tr key={title} className="not-last:border-b not-last:border-hairline">
                <th scope="row" className="px-3 py-3 align-top font-medium text-ink sm:px-4">
                  <Icon size={16} className="mb-1 text-[var(--accent-hover)]" aria-hidden="true" />
                  {title}
                </th>
                <td className="px-3 py-3 align-top text-body sm:px-4">{without}</td>
                <td className="px-3 py-3 align-top font-medium text-ink sm:px-4">{withVizora}</td>
              </tr>
            ))}
          </tbody>
        </table>

        <a href="#demo" className={`mt-6 inline-flex items-center gap-1`}>
          See the same customer in the demo <ArrowDown size={15} aria-hidden="true" />
        </a>
      </div>
    </section>
  );
}