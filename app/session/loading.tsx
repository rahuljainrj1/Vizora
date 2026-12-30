import { PreviewLoader } from "@/components/session/preview-loader";

// This boundary wraps the async [id] layout, including its initial session read.
export default function OpeningSession(){
  return <main className="grid min-h-svh place-content-center justify-items-center gap-6 bg-canvas p-6">
    <span className="text-2xl font-semibold tracking-tight text-ink">Vizora</span>
    <PreviewLoader label="Opening your showroom…"/>
  </main>;
}
