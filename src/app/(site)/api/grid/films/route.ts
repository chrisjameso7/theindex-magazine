import { filmList } from "@/grid/data";
export const dynamic = "force-dynamic";
// The film search list. Changes once a week, so browsers and Cloudflare keep it for hours.
export async function GET() {
  try {
    return new Response(await filmList(), {
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "public, max-age=21600, s-maxage=86400" },
    });
  } catch {
    return Response.json([], { status: 503, headers: { "Cache-Control": "no-store" } });
  }
}
