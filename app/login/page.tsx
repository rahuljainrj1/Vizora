import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { vendorDestination } from "@/lib/supabase/auth";

const notices: Record<string, string> = {
  invalid: "Check your details and use at least eight characters for a new password.",
  "signup-failed": "We couldn't create the account. Check your details or try signing in.",
  "login-failed": "Couldn't sign in. Check your email and password and confirm your email address.",
  confirm: "Check your email for a confirmation link. Open it in this browser, or sign in after confirming.",
  callback: "If your email is confirmed, sign in with your password to continue.",
};

export default async function LoginPage({
  searchParams,
}: {
  searchParams: Promise<{ mode?: string; notice?: string; next?: string }>;
}) {
  const params = await searchParams;
  const signup = params.mode === "signup";
  const destination = vendorDestination(params.next);
  const next = encodeURIComponent(destination);
  const notice = params.notice && Object.hasOwn(notices, params.notice) ? notices[params.notice] : null;

  return (
    <main className="mx-auto grid min-h-screen max-w-md content-center gap-6 px-4 py-10 text-ink">
      <Link href="/" className="font-semibold">Vizora</Link>
      <h1 className="editorial-title text-4xl">{signup ? "Create a showroom account" : "Sign in to Vizora"}</h1>
      {notice ? <p role="status" className="text-sm text-body">{notice}</p> : null}
      <form method="post" action="/auth/session" className="grid gap-4">
        <input type="hidden" name="intent" value={signup ? "signup" : "login"} />
        <input type="hidden" name="next" value={destination} />
        {signup ? (
          <label className="grid gap-2">Showroom name
            <Input name="businessName" autoComplete="organization" maxLength={120} required />
          </label>
        ) : null}
        <label className="grid gap-2">Email
          <Input name="email" type="email" autoComplete="email" maxLength={254} required />
        </label>
        <label className="grid gap-2">Password
          <Input name="password" type="password" autoComplete={signup ? "new-password" : "current-password"} minLength={signup ? 8 : undefined} maxLength={256} required />
        </label>
        <Button type="submit">{signup ? "Create account" : "Sign in"}</Button>
      </form>
      <Link className="underline" href={signup ? `/login?next=${next}` : `/login?mode=signup&next=${next}`}>
        {signup ? "Already have an account? Sign in" : "Create a showroom account"}
      </Link>
    </main>
  );
}
