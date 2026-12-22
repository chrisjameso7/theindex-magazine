import Link from "next/link";
import IndexBoard from "@/components/IndexBoard";
import { isKind, isMonth, KINDS, monthLabel, type Kind } from "@/people/core";
import { chart, chartMonths, currentMonth, currentVoter, latestMonth, myVotes } from "@/people/data";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "The Index: who’s biggest this month",
  description: "The actors and musicians getting the most attention this month, ranked from real data, with a fan vote for who had the best month.",
  alternates: { canonical: "/the-index" },
};

export default async function TheIndex({ searchParams }: { searchParams: Promise<{ kind?: string; month?: string; signedin?: string }> }) {
  const sp = await searchParams;
  const kind: Kind = isKind(sp.kind) ? sp.kind : "actors";
  const latest = await latestMonth();
  const month = sp.month && isMonth(sp.month) ? sp.month : latest;
  const current = month === currentMonth();
  const [board, months, voter] = await Promise.all([
    month ? chart(month, kind) : Promise.resolve({ rows: [], voters: 0 }),
    chartMonths(),
    currentVoter(),
  ]);
  const mine = voter && current ? (await myVotes(voter.id))[kind] : [];
  const rows = board.rows.map((r) => ({
    qid: r.qid, name: r.name, slug: r.slug, rank: r.rank, votes: r.votes, image: r.image,
    perDay: r.views / Math.max(1, r.days),
    change: r.prevDays > 0 && r.prevViews > 0 ? Math.round(((r.views / r.days - r.prevViews / r.prevDays) / (r.prevViews / r.prevDays)) * 100) : null,
  }));
  const q = (k: Kind, m?: string | null) => `/the-index?kind=${k}${m && m !== latest ? `&month=${m}` : ""}`;

  return (
    <main id="main-content" className="wrap ix-page">
      <header className="page-head ix-head">
        <div>
          <span className="kicker kicker--ink">{month ? monthLabel(month) : "The Index"}{current ? " · updated daily" : ""}</span>
          <h1>Who’s <i className="signal-text">biggest</i> right now</h1>
          <p>The actors and musicians getting the most attention this month, ranked by how many people look them up each day. Then you vote on who actually had the best month.</p>
        </div>
      </header>

      {sp.signedin && voter && <p className="ix-flash">You’re signed in as {voter.email}. Cast your votes below.</p>}

      <nav className="ix-tabs" aria-label="Charts">
        {KINDS.map((k) => (
          <Link key={k.key} href={q(k.key, month)} className={k.key === kind ? "is-on" : ""} aria-current={k.key === kind ? "page" : undefined}>{k.label}</Link>
        ))}
        {months.length > 1 && (
          <span className="ix-months">
            {months.slice(0, 6).map((m) => (
              <Link key={m} href={q(kind, m)} className={m === month ? "is-on" : ""}>{monthLabel(m).replace(/ \d{4}$/, "")}</Link>
            ))}
          </span>
        )}
      </nav>

      {rows.length === 0 ? (
        <section className="grid-soon"><h2>The first chart lands <i>soon.</i></h2><p>We’re counting this month’s attention for the biggest names in film, TV and music.</p></section>
      ) : (
        <>
          <div className="ix-legend" aria-hidden>
            <span>#</span><span>Name</span><span>Attention</span><span>vs last month</span><span>Fan vote</span>
          </div>
          <IndexBoard kind={kind} rows={rows} voters={board.voters} mine={mine} signedIn={!!voter} current={current} />
          {!current && month && <p className="grid-small">Voting for {monthLabel(month)} is closed. <Link href={q(kind)}>See this month</Link>.</p>}
        </>
      )}

      <section className="grid-how ix-how" aria-labelledby="ix-how-title">
        <h2 id="ix-how-title">How The Index works</h2>
        <ol>
          <li><b>Attention.</b> We count how many times people read each person’s English Wikipedia page every day, and rank by the daily average for the month so far. The arrow compares it with last month.</li>
          <li><b>Fan vote.</b> Each reader can back up to three people a month in each chart. The percentage is the share of voters who backed them. There are no downvotes.</li>
          <li><b>Every month starts fresh.</b> Past months stay in the archive, so you can see who rose and who faded.</li>
        </ol>
        <p className="grid-small">Page views come from the Wikimedia Foundation’s public statistics. We count people, not bots. Photos come from Wikimedia Commons under free licences; each person’s page credits the photographer.</p>
        {voter && (
          <form action="/api/index/signout" method="post" className="grid-small">
            Signed in as {voter.email}. <button className="ix-linkbtn">Sign out</button>
          </form>
        )}
        <p className="grid-small">Want a daily game too? <Link href="/grid">Play today’s Grid</Link>.</p>
      </section>
    </main>
  );
}
