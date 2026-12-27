// Repository files that must not be served from the website.
export const onRequest = () => new Response("Not found", { status: 404, headers: { "Cache-Control": "no-store" } });
