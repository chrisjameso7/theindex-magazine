import { NextResponse } from "next/server";
import { signVoter, VOTER_COOKIE } from "@/people/core";
import { consumeToken, voterSecret } from "@/people/data";
export const dynamic = "force-dynamic";
// The emailed link opens a page with a button that posts here. Doing the sign-in on a POST
// stops email scanners that pre-open links from using up the one-time token.
export async function POST(req: Request) {
  const form = await req.formData().catch(() => null);
  const token = String(form?.get("t") ?? "");
  const origin = new URL(req.url).origin;
  try {
    const id = await consumeToken(token);
    if (!id) return NextResponse.redirect(`${origin}/the-index/signin?expired=1`, 303);
    const res = NextResponse.redirect(`${origin}/the-index?signedin=1`, 303);
    res.cookies.set(VOTER_COOKIE, await signVoter(id, voterSecret()), {
      httpOnly: true, secure: origin.startsWith("https"), sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 365,
    });
    return res;
  } catch {
    return NextResponse.redirect(`${origin}/the-index/signin?error=1`, 303);
  }
}
