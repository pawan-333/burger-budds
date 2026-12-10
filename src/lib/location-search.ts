import type { Outlet } from "@/types/database";

const GENERIC_TOKENS = new Set([
  "gwalior",
  "india",
  "madhya",
  "pradesh",
  "mp",
  "burger",
  "budds",
  "outlet",
  "store",
  "road",
  "main",
]);

function normalizeText(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9\s]/g, " ").replace(/\s+/g, " ").trim();
}

/**
 * Matches a user search query against known active outlets by 6-digit pincode
 * or primary locality name while ignoring generic city/brand terms like "gwalior".
 */
export function matchOutletLocation(
  query: string,
  outlets: Outlet[]
): { lat: number; lng: number } | null {
  const normalized = normalizeText(query);
  if (normalized.length < 3) return null;

  const pinMatch = query.match(/\b\d{6}\b/);
  if (pinMatch) {
    const byPin = outlets.find((o) => o.address.includes(pinMatch[0]));
    if (byPin) return { lat: byPin.lat, lng: byPin.lng };
  }

  const meaningfulTokens = normalized
    .split(" ")
    .filter((token) => token.length >= 4 && !GENERIC_TOKENS.has(token));
  if (meaningfulTokens.length === 0) return null;

  for (const outlet of outlets) {
    const locality = normalizeText(outlet.area.split(",")[0] || outlet.area);
    const title = normalizeText(outlet.name);
    if (!locality) continue;
    if (
      normalized.includes(locality) ||
      (meaningfulTokens.every((token) => locality.includes(token) || title.includes(token)) &&
        meaningfulTokens.join(" ").length >= 4)
    ) {
      return { lat: outlet.lat, lng: outlet.lng };
    }
  }

  return null;
}

type FetchFn = typeof fetch;

/**
 * Resolves a pincode or locality query to coordinates using outlet matching first,
 * Mapbox Geocoding when configured, and OpenStreetMap Nominatim as fallback.
 */
export async function resolveLocalityCoordinates(
  query: string,
  options: {
    mapboxToken?: string;
    outlets?: Outlet[];
    fetchFn?: FetchFn;
  } = {}
): Promise<{
  location?: { lat: number; lng: number };
  error?: string;
  status: number;
}> {
  const fetchImpl = options.fetchFn || fetch;
  const outlets = options.outlets || [];

  const matchedOutlet = matchOutletLocation(query, outlets);
  if (matchedOutlet) {
    return { location: matchedOutlet, status: 200 };
  }

  let upstreamError = false;

  if (options.mapboxToken) {
    try {
      const url =
        "https://api.mapbox.com/geocoding/v5/mapbox.places/" +
        encodeURIComponent(query) +
        ".json?country=in&limit=1&access_token=" +
        encodeURIComponent(options.mapboxToken);
      const response = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
      if (response.ok) {
        const data = await response.json();
        const center = data?.features?.[0]?.center;
        if (
          Array.isArray(center) &&
          center.length >= 2 &&
          Number.isFinite(Number(center[1])) &&
          Number.isFinite(Number(center[0]))
        ) {
          return {
            location: { lat: Number(center[1]), lng: Number(center[0]) },
            status: 200,
          };
        }
      } else {
        upstreamError = true;
      }
    } catch {
      upstreamError = true;
    }
  }

  try {
    const nominatimUrl =
      "https://nominatim.openstreetmap.org/search?format=jsonv2&countrycodes=in&viewbox=78.00,26.38,78.38,26.05&limit=1&q=" +
      encodeURIComponent(query);
    const response = await fetchImpl(nominatimUrl, {
      headers: {
        "User-Agent": "BurgerBuddsWeb/1.0 (https://www.burgerbudds.in)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(6000),
    });
    if (response.ok) {
      const results = await response.json();
      const first = Array.isArray(results) ? results[0] : null;
      const lat = Number(first?.lat);
      const lng = Number(first?.lon);
      if (first && Number.isFinite(lat) && Number.isFinite(lng)) {
        return { location: { lat, lng }, status: 200 };
      }
      return {
        error: "No location found for that pincode or locality. Use current location or explore stores.",
        status: 200,
      };
    }
    upstreamError = true;
  } catch {
    upstreamError = true;
  }

  if (upstreamError) {
    return {
      error: "Location search temporarily unavailable. Use current location or explore stores.",
      status: 503,
    };
  }

  return {
    error: "No location found",
    status: 200,
  };
}
