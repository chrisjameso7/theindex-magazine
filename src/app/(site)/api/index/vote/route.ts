import { isKind } from "@/people/core";
import { castVote, currentVoter } from "@/people/data";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const voter = await currentVoter();
  if (!voter) return Response.json({ error: "signin" }, { status: 401, headers: { "Cache-Control": "no-store" } });
  try {
    const { kind, qid } = (await req.json()) as { kind?: string; qid?: string };
    if (!isKind(kind)) return Response.json({ error: "That vote didn’t look right." }, { status: 400 });
    const r = await castVote(voter.id, kind, String(qid ?? ""));
    return Response.json(r, { status: r.error ? 400 : 200, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Couldn’t save that vote. Try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
