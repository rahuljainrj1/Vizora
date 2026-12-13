import Link from "next/link";

export const metadata = { title: "Terms | Vizora" };

export default function TermsPage() {
  return (
    <main className="vizora-page vizora-page-flow py-(--vizora-page-top)">
      <header className="vizora-page-heading">
        <div>
          <p className="uppercase-label text-muted">Legal</p>
          <h1 className="mt-2 text-h1 font-semibold">Terms</h1>
          <p className="mt-2 max-w-2xl text-reading text-body">These terms explain how customer selections and activity are used in a shared Vizora session.</p>
        </div>
      </header>

      <section className="max-w-3xl space-y-6 text-reading leading-relaxed text-ink">
        <div>
          <h2 className="text-h3 font-semibold">Shared selections</h2>
          <p className="mt-2">When you use a customer session, your shortlist, decisions, notes, and discussion updates are shared with the showroom that provided the session.</p>
        </div>
        <div>
          <h2 className="text-h3 font-semibold">Session activity</h2>
          <p className="mt-2">The showroom may see activity associated with the selection, such as opening the session, viewing products, comparing products, and updates you submit.</p>
        </div>
        <div>
          <h2 className="text-h3 font-semibold">Browser identifier</h2>
          <p className="mt-2">If browser storage is available, Vizora uses a browser identifier to recognize repeat opens. Clearing browser storage may cause a later visit to be recognized as a new browser.</p>
          <p className="mt-2"><Link href="/cookies" className="underline underline-offset-2">Read the Cookie Policy</Link>.</p>
        </div>
      </section>
    </main>
  );
}
