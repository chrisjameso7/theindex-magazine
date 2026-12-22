import { checkGuess } from "@/grid/data";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { day?: string; cell?: number; film?: string };
    const r = await checkGuess(String(b.day ?? ""), Number(b.cell), String(b.film ?? ""));
    return Response.json(r, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return Response.json({ error: "Couldn’t check that answer. Try again." }, { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
