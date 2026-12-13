import { NextRequest, NextResponse } from "next/server";
import { BADAGAON_OUTLET } from "@/lib/seed-data";
import { QR_LOCK_PARAM } from "@/lib/qr-lock";

export function GET(req: NextRequest) {
  return NextResponse.redirect(
    new URL(`/order/${BADAGAON_OUTLET.slug}?${QR_LOCK_PARAM}=1`, req.url),
    307
  );
}
