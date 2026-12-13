import { BADAGAON_OUTLET } from "@/lib/seed-data";

export const QR_LOCK_STORAGE_KEY = "bb_locked_outlet_slug_v1";
export const QR_LOCK_PARAM = "qr";

const VALID_SLUG_RE = /^[a-z0-9-]+$/;

export function isValidOutletSlug(slug: string | null | undefined): slug is string {
  return typeof slug === "string" && VALID_SLUG_RE.test(slug);
}

/** Extract outlet slug from an /order/<slug>?qr=1 entry URL. */
export function extractQrLockSlug(pathname: string, search: string): string | null {
  if (!pathname.startsWith("/order/")) return null;
  const params = new URLSearchParams(search);
  if (params.get(QR_LOCK_PARAM) !== "1") return null;
  const slug = pathname.slice("/order/".length).split("/")[0]?.trim() || "";
  return isValidOutletSlug(slug) ? slug : null;
}

/** Redirect customer store-discovery routes back to the QR-locked outlet. */
export function getLockedRedirectPath(
  pathname: string,
  search: string,
  lockedSlug: string | null
): string | null {
  if (!isValidOutletSlug(lockedSlug)) return null;
  if (pathname === "/" || pathname === "/stores") {
    return `/order/${lockedSlug}`;
  }
  if (pathname.startsWith("/order/")) {
    const currentSlug = pathname.slice("/order/".length).split("/")[0]?.trim() || "";
    const isNewQrScan = new URLSearchParams(search).get(QR_LOCK_PARAM) === "1";
    if (!isNewQrScan && currentSlug && currentSlug !== lockedSlug) {
      return `/order/${lockedSlug}`;
    }
  }
  return null;
}

export function getOutletQrUrl(
  slug: string,
  origin = "https://www.burgerbudds.in"
): string {
  const cleanOrigin = origin.replace(/\/+$/, "");
  if (slug === BADAGAON_OUTLET.slug) {
    return `${cleanOrigin}/badagaon`;
  }
  return `${cleanOrigin}/order/${slug}?${QR_LOCK_PARAM}=1`;
}
