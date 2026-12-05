import { getWards } from "@/lib/api/public";

/**
 * Wards of one province for the search form (T29: the browser calls the web server,
 * never the backend). Catalog data changes rarely, so Cloudflare may cache it for a day.
 */
export async function GET(_request: Request, { params }: RouteContext<"/api/catalog/provinces/[code]/wards">) {
  const { code } = await params;
  if (!/^\d{1,3}$/.test(code)) return Response.json({ error: { code: "NOT_FOUND" } }, { status: 404 });
  const wards = await getWards(code);
  if (!wards) return Response.json({ error: { code: "PROVINCE_NOT_FOUND" } }, { status: 404 });
  return Response.json(
    { data: wards.map(({ code, name, fullName, slug }) => ({ code, name, fullName, slug })) },
    { headers: { "Cache-Control": "public, max-age=3600, s-maxage=86400" } },
  );
}
