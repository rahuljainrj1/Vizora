export function SetupPanel({ message }: { message: string }) {
  return (
    <div className="rounded-[6px] border border-hairline bg-surface-soft p-6 shadow-[0_18px_45px_rgba(40,44,63,0.05)] sm:p-8">
      <p className="uppercase-label mb-3 text-muted">Setup required</p>
      <h2 className="editorial-title text-4xl leading-none">Connect Supabase</h2>
      <p className="mt-4 max-w-2xl text-body">{message}</p>
      <pre className="mt-6 overflow-x-auto border border-hairline bg-surface-card p-4 text-sm text-body">
        NEXT_PUBLIC_SUPABASE_URL=...
        {"\n"}NEXT_PUBLIC_SUPABASE_ANON_KEY=...
        {"\n"}SUPABASE_SERVICE_ROLE_KEY=...
      </pre>
    </div>
  );
}
