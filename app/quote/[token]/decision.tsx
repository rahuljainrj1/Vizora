"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { apiFetch } from "@/lib/client-api";

export function Decision({ token, status, total, options }: { options: {name:string; total:string; saving:string}[]; token: string; status: string; total: string }) {
  const [omit, setOmit] = useState("");
  const preview = omit ? options[Number(omit)] : undefined;
  const [answer, setAnswer] = useState(status);
  const [choice, choose] = useState<"accepted" | "changes_requested" | null>(null);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [draftKey, setDraftKey] = useState("general");
  const message = drafts[draftKey] ?? "";
  const setMessage = (value: string) => setDrafts(current => ({...current, [draftKey]: value}));
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState("");

  async function submit() {
    if (!choice || busy) return;
    setFailure("");
    setBusy(true);
    try {
      setAnswer(await apiFetch<string>("/api/quote/" + token, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify(choice === "accepted" ? { decision: choice } : { decision: choice, note: message.trim() }),
      }));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "Couldn’t confirm your response. Try again.");
    } finally {
      setBusy(false);
    }
  }

  if (answer !== "shared") return <div role="status" className="grid gap-2 rounded-panel bg-accent-soft p-4">
    <h2 className="text-h4 font-semibold">{answer === "accepted" ? "Estimate accepted" : "Changes requested"}</h2>
    <p className="text-detail">{answer === "accepted" ? "The showroom has your acceptance. No payment has been taken." : "The showroom has your feedback and can prepare a revised estimate."}</p>
  </div>;

  return <div className="grid gap-3">
    {!choice && options.length > 0 && <details className="border-b border-hairline pb-3">
      <summary className="cursor-pointer text-detail font-semibold">What if I leave an item out?</summary>
      <label className="mt-3 grid min-w-0 gap-1 text-detail">Preview without
        <Select className="w-full min-w-0"
          value={omit} onChange={event => setOmit(event.target.value)}>
          <option value="">Choose one item</option>
          {options.map((item,index) => <option key={index} value={index}>{item.name}</option>)}
        </Select>
      </label>
      {preview && <div className="mt-3 grid gap-2 rounded-control bg-accent-soft p-3 text-detail">
        <p role="status">Without {preview.name} · <strong>{preview.total}</strong> ({preview.saving} less)</p>
        <p>Preview only. Other charges, discount terms and tax rate stay the same. The original estimate of {total} still applies.</p>
        <Button variant="outline" onClick={() => {
          setDraftKey(omit);
          setDrafts(current => ({...current, [omit]: current[omit] ?? "Please revise the estimate without item " + preview.name + "."}));
          choose("changes_requested");
        }}>Request this change</Button>
      </div>}
    </details>}
    {choice === "changes_requested" && <label className="grid gap-2 text-label">
      What would you like changed?
      <Textarea rows={4} maxLength={2000} value={message} disabled={busy}
        onChange={e => setMessage(e.target.value)} placeholder="For example, please price the oak cabinets with satin handles." />
    </label>}
    {choice === "accepted" && <p className="text-detail">Confirm that you accept this estimate for <strong>{total}</strong>. This records your decision with the showroom. No payment will be taken.</p>}
    {!choice && <p className="text-detail text-body">One response applies to everyone using this link. Please review the details together before replying.</p>}
    {failure && <p role="alert" className="text-detail text-danger">{failure}</p>}
    <div className="grid gap-2 sm:grid-cols-2">
      {choice ? <>
        <Button loading={busy} disabled={busy || (choice === "changes_requested" && !message.trim())} onClick={submit}>
          {choice === "accepted" ? "Confirm acceptance" : "Send change request"}
        </Button>
        <Button variant="outline" disabled={busy} onClick={() => { choose(null); setFailure(""); }}>Back</Button>
      </> : <>
        <Button variant="ink" onClick={() => choose("accepted")}>Accept estimate</Button>
        <Button variant="outline" onClick={() => { setDraftKey("general"); choose("changes_requested"); }}>Request changes</Button>
      </>}
    </div>
  </div>;
}
