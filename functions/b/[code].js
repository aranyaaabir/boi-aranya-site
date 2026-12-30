// Short book share links: /b/<slug> -> /?b=<slug>
// The slug is a hash of the book's deterministic sealed token,
// computed in index.html (baShortCode). This function only routes
// the pretty path to the homepage, which resolves the slug against
// the catalogue and opens the reader. Old long ?book=<TOKEN> links
// are untouched and keep working.
export async function onRequest(context) {
  const { request } = context;
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method Not Allowed", { status: 405, headers: { allow: "GET, HEAD" } });
  }
  const code = String((context.params && context.params.code) || "");
  if (!/^[a-z0-9]{6,16}$/.test(code)) {
    return Response.redirect(new URL("/", request.url).toString(), 302);
  }
  const dest = new URL("/", request.url);
  dest.searchParams.set("b", code);
  // Preserve campaign params (utm_*) so shared-link attribution survives.
  const src = new URL(request.url);
  for (const [k, v] of src.searchParams) {
    if (k !== "b" && k !== "book") dest.searchParams.set(k, v);
  }
  return Response.redirect(dest.toString(), 302);
}
