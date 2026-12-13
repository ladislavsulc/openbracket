// The Cloudflare entrypoint supplies the D1-backed reader. Local development,
// static export, and preview builds work entirely from the bundled snapshot.
export async function GET(_request: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  return new Response(null, { status: ["players", "tournaments", "scores"].includes(name) ? 204 : 404 });
}
