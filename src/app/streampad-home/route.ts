import { getCloudflareContext } from "@opennextjs/cloudflare";

// The front page of streampad.lumiereindex.com. The page itself is the static
// file public/streampad/index.html; next.config.ts rewrites that host's "/" here.
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  const assets = (env as { ASSETS?: { fetch: typeof fetch } }).ASSETS;
  if (!assets) return new Response("Not found", { status: 404 });
  const page = await assets.fetch(new URL("/streampad/", request.url));
  return new Response(page.body, {
    status: page.status,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "public, max-age=300",
      "X-Content-Type-Options": "nosniff",
    },
  });
}
