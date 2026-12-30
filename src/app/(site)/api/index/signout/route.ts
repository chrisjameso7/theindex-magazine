import { NextResponse } from "next/server";
import { VOTER_COOKIE } from "@/people/core";
export const dynamic = "force-dynamic";
export async function POST(req: Request) {
  const res = NextResponse.redirect(`${new URL(req.url).origin}/the-index`, 303);
  res.cookies.delete(VOTER_COOKIE);
  return res;
}
