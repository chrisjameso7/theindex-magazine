// Cards are not drawn here: drawing one takes more than a Worker is allowed and takes the site down with it.
export async function GET(request: Request) {
  return Response.redirect(new URL("/brand/og.png", request.url), 302);
}
