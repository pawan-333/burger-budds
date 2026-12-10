import { NextRequest, NextResponse } from "next/server";
import { listOutlets } from "@/lib/server-db";
import { resolveLocalityCoordinates } from "@/lib/location-search";

export async function GET(req: NextRequest) {
  const q = req.nextUrl.searchParams.get("q")?.trim();
  if (!q || q.length > 200) {
    return NextResponse.json({ error: "Enter a locality or pincode" }, { status: 400 });
  }

  const outlets = await listOutlets().catch(() => []);
  const result = await resolveLocalityCoordinates(q, {
    mapboxToken: process.env.MAPBOX_ACCESS_TOKEN,
    outlets,
  });

  if (result.location) {
    return NextResponse.json({ location: result.location }, { status: 200 });
  }
  return NextResponse.json(
    { error: result.error || "Location search unavailable" },
    { status: result.status }
  );
}
