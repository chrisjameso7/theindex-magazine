import Link from "next/link";
import NewsletterSignup from "@/components/NewsletterSignup";
import { getCMS } from "@/lib/cms";
import { callItScenes } from "@/cms/collections/call-it";

export const dynamic = "force-dynamic";
export const metadata = {
  title: "The Index: call who’s next",
  description:
    "Pick the artists you think are about to blow up. We track their real growth, and whoever calls it first tops the board.",
  alternates: { canonical: "/the-index" },
};

async function trackedArtists() {
  try {
    const cms = await getCMS();
    const res = await cms.find({
      collection: "artists",
      user: null,
      overrideAccess: false,
      depth: 0,
      limit: 300,
      sort: "name",
      select: { name: true, scene: true },
    });
    return res.docs;
  } catch {
    return [];
  }
}

const steps = [
  {
    title: "Pick five",
    body: "Each week, choose five artists from the board you think are about to blow up. Picks lock on Thursday.",
  },
  {
    title: "We track the numbers",
    body: "Every day we record each artist’s YouTube views, Wikipedia searches and Last.fm listeners. A small artist doubling counts the same as a big one doubling.",
  },
  {
    title: "Early calls score more",
    body: "Your picks score on how fast they grew that week. Pick someone while they’re small and their points count up to double.",
  },
];

export default async function TheIndexPage() {
  const artists = await trackedArtists();
  const scenes = callItScenes.map((s) => ({ key: s.value, label: s.label }));
  return (
    <main id="main-content" className="wrap">
      <header className="page-head">
        <div>
          <span className="kicker kicker--ink">Opening in December</span>
          <h1>
            The <i className="signal-text">Index</i>
          </h1>
          <p>
            Call who’s next before everyone else does. Pick the artists you think are about to blow up, we track
            their real growth, and whoever called it first tops the board.
          </p>
        </div>
      </header>

      <ol className="call-steps">
        {steps.map((s, i) => (
          <li key={s.title}>
            <span className="rank">{String(i + 1).padStart(2, "0")}</span>
            <span>
              <b>{s.title}</b>
              <span>{s.body}</span>
            </span>
          </li>
        ))}
      </ol>

      <NewsletterSignup />

      {artists.length > 0 && (
        <section className="call-board" aria-labelledby="board-title">
          <h2 id="board-title">
            Already tracking <i>{artists.length} artists.</i>
          </h2>
          <p>We’re building up their numbers now, so the board has real history on day one.</p>
          {scenes.map((scene) => {
            const names = artists.filter((a) => a.scene === scene.key);
            if (!names.length) return null;
            return (
              <div key={scene.key} className="call-scene">
                <span className="kicker kicker--ink">{scene.label}</span>
                <p>{names.map((a) => a.name).join(" · ")}</p>
              </div>
            );
          })}
        </section>
      )}

      <section className="tip-banner" aria-labelledby="tip-title">
        <h2 id="tip-title">
          Someone missing? <i>Put us on.</i>
        </h2>
        <Link className="pill pill--signal" href="/put-us-on">
          Suggest an artist
        </Link>
      </section>
    </main>
  );
}
