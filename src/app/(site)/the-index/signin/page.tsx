import Link from "next/link";
import { SignInForm } from "@/components/IndexBoard";

export const dynamic = "force-dynamic";
export const metadata = { title: "Sign in to vote", robots: { index: false } };

export default async function SignIn({ searchParams }: { searchParams: Promise<{ t?: string; expired?: string; error?: string }> }) {
  const sp = await searchParams;
  const token = typeof sp.t === "string" && /^[A-Za-z0-9_-]{20,100}$/.test(sp.t) ? sp.t : null;
  return (
    <main id="main-content" className="wrap ix-page">
      <header className="page-head ix-head">
        <div>
          <span className="kicker kicker--ink">The Index</span>
          {token ? <h1>One tap <i className="signal-text">to vote</i></h1> : <h1>Sign in <i className="signal-text">to vote</i></h1>}
        </div>
      </header>
      <section className="grid-soon ix-signin-box">
        {token ? (
          <form action="/api/index/confirm" method="post">
            <input type="hidden" name="t" value={token} />
            <p>Finish signing in on this device.</p>
            <button className="pill pill--signal">Sign in and vote</button>
          </form>
        ) : (
          <>
            {sp.expired && <p className="ix-error">That link has expired or was already used. Get a new one below.</p>}
            {sp.error && <p className="ix-error">Something went wrong. Get a new link below.</p>}
            <SignInForm />
          </>
        )}
      </section>
      <p className="grid-small ix-foot"><Link href="/the-index">← Back to The Index</Link></p>
    </main>
  );
}
