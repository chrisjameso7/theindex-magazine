import { recordEvent } from "@/grid/data";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  try {
    const b = (await req.json()) as { day?: string; type?: string; pid?: string };
    await recordEvent(String(b.day ?? ""), String(b.type ?? ""), String(b.pid ?? ""));
  } catch {
    // Counting is best-effort; never break the game over it.
  }
  return new Response(null, { status: 204, headers: { "Cache-Control": "no-store" } });
}
