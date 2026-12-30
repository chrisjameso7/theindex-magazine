import { requestSignIn } from "@/people/data";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const { email } = (await req.json()) as { email?: string };
    const origin = new URL(req.url).origin;
    const r = await requestSignIn(String(email ?? ""), origin);
    return Response.json(r, { status: r.ok ? 200 : 400, headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ ok: false, error: "Something went wrong. Try again in a minute." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
