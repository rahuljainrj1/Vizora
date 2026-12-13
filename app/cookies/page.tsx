import Link from "next/link";

export const metadata = { title: "Cookie Policy | Vizora" };

export default function CookiePolicyPage() {
  return (
    <main className="vizora-page vizora-page-flow py-(--vizora-page-top)">
      <header className="vizora-page-heading">
        <div>
          <p className="uppercase-label text-muted">Legal</p>
          <h1 className="mt-2 text-h1 font-semibold">Cookie Policy</h1>
          <p className="mt-2 max-w-2xl text-reading text-body">How Vizora uses browser storage during customer sessions.</p>
        </div>
      </header>

      <section className="max-w-3xl space-y-6 text-reading leading-relaxed text-ink">
        <div>
          <h2 className="text-h3 font-semibold">Recognizing repeat opens</h2>
          <p className="mt-2">If browser storage is available, Vizora stores a random browser identifier so repeat opens of a customer selection can be recognized. The identifier is not a name or account profile.</p>
        </div>
        <div>
          <h2 className="text-h3 font-semibold">Selection activity</h2>
          <p className="mt-2">Activity from a customer selection may be shown to the showroom that shared it. This can include session opens and product views. The customer session displays this information while you browse.</p>
        </div>
        <div>
          <h2 className="text-h3 font-semibold">Managing browser storage</h2>
          <p className="mt-2">You can clear browser storage through your browser settings. If you do, Vizora may not recognize repeat opens from that browser.</p>
          <p className="mt-2"><Link href="/terms" className="underline underline-offset-2">Read the Terms</Link>.</p>
        </div>
      </section>
    </main>
  );
}
