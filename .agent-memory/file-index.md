# Burger Budds file index
Verified from targeted source inspection on 2026-10-23; working tree includes uncommitted fixes.
PLAN.md · implementation source of truth; task IDs and order · verified@2026-10-23
progress.md · phase history, defaults, remaining work; not proof of validation · verified@2026-10-23
package.json · Next.js 15.5.27, React 19.3, TypeScript, Tailwind, Supabase; scripts · verified@2026-10-23
src/lib/server-db.ts · getMenuBundle, parallel catalog reads, per-render cache; legacy fallback · verified@2026-10-23
src/types/database.ts · outlet/menu/order types; read relevant slices only · verified@2026-10-23
src/lib/outlet-hours.ts · India-time schedule and manual-pause checks · verified@2026-10-23
src/lib/access.ts · scoped server authorization; new and legacy memberships · verified@2026-10-23
src/lib/pricing.ts · authoritative bill calculation and coupon validation · verified@2026-10-23
src/lib/wallet.ts · server-side available coins minus reservations · verified@2026-10-23
src/context/AppContext.tsx · customer outlet/cart/auth/address state; sensitive · verified@2026-10-23
src/components/layout/GlobalHeader.tsx · navigation; duplicate stores link fixed locally · verified@2026-10-23
src/components/menu/OrderMenuClient.tsx · menu/realtime; visible guarded 15s polling · verified@2026-10-23
src/app/api/menu/route.ts · public menu GET, authorized merchant PATCH · verified@2026-10-23
src/app/api/orders/route.ts · order validation, identity, atomic RPC call, outlet summary join · verified@2026-12-14
src/app/api/orders/[id]/status/route.ts · authorized status transitions; dead code removed · verified@2026-10-23
src/app/api/auth/otp/route.ts · OTP send/verify, consent, security challenge · verified@2026-10-23
src/components/stores/StoreFinder.tsx · nearest-store location flow · verified@2026-10-23
src/app/order/[slug]/page.tsx · outlet page, metadata, structured data · verified@2026-10-23
supabase/migrations/009_multi_outlet_foundation.sql · new catalog/roles; unapplied locally · verified@2026-10-23
supabase/migrations/010_role_hardening.sql · grants and membership compatibility · verified@2026-10-23
supabase/migrations/011_menu_publish.sql · transactional central menu publishing · verified@2026-10-23
supabase/migrations/012_auth_rate_limits.sql · persistent OTP rate-limit RPC · verified@2026-10-23
supabase/migrations/013_offers_coins.sql · coupon use and coins reservations · verified@2026-10-23
tests/menu-schema-compat.test.cjs · missing catalog and permission regression tests · verified@2026-10-23
next.config.mjs · NEXT_BUILD_DIR selects build output; default dev .next-dev · verified@2026-10-23
src/app/loading.tsx · shared navigation skeleton, outlet/store boundaries reuse it · verified@2026-10-23

src/lib/geolocation.ts · bounded GPS retry, validation, permission/HTTPS messages, abort · verified@2026-10-24
tests/geolocation.test.cjs · 11 GPS success/error/cancel regression cases · verified@2026-10-24
src/components/modals/AddressModal.tsx · mobile GPS feedback and stale zone-request cancellation · verified@2026-10-24

src/components/maps/DeliveryMap.tsx · Leaflet delivery pin, tip anchor, drag/click and radius overlay · verified@2026-10-24

src/app/checkout/[cartId]/page.tsx · outlet-based fees, consistent estimates, confirmed bill guard · reviewed@2026-10-24
src/app/api/cart/price/route.ts · server pricing; wallet lookup only when redeeming · reviewed@2026-10-24
supabase/migrations/017_set_badagaon_delivery_fees.sql · Badagaon 349/29 fee rule; data applied · reviewed@2026-10-24

src/app/api/orders/route.ts · verified-user orders, COD creation; wallet read only when requested · verified@2026-10-24
tests/order-placement.test.cjs · COD/coins dependency, fee boundaries, quote parity, DB failure · verified@2026-10-24

src/lib/order-rider.ts · validates rider contact; encodes/reads atomic handover event notes · verified@2026-10-24
src/app/api/orders/[id]/status/route.ts · validates manual rider details and passes transaction note · verified@2026-10-24
src/app/track/[orderId]/page.tsx · live order tracking, rider contact, dynamic order outlet & menu link · verified@2026-12-14
src/lib/order-alert.ts · Happy Bell synth chain, wake/vibrate/title alerts, OS notifications · verified@2026-12-05
src/app/merchant/page.tsx · Happy Bell order alarm + popup notification controls · verified@2026-12-05
src/lib/print-receipt.ts · 80mm KOT/Bill visibility, short tokens, IST timestamp helpers · verified@2026-12-05
src/app/globals.css · Tailwind base tokens and 80mm thermal pitch-black auto-cut `@media print` · verified@2026-12-05
desktop/package.json · Electron 41.7.1 + sequential portable/NSIS Win x64 build config · verified@2026-12-07
desktop/main.cjs · Sandboxed merchant window, trusted-origin notifications, Update menu · verified@2026-12-07
desktop/updater.cjs · Pinned GitHub Releases latest.yml parser, redirect guard, SHA-512 verifier · verified@2026-12-07
desktop/security.test.cjs · 6 unit/security tests for isolation, permissions, and updater · verified@2026-12-07
src/app/rider/page.tsx · Rider mobile PIN login, active deliveries, cash/Cashfree UPI QR, history · verified@2026-12-10
src/app/admin/riders/page.tsx · Super-admin rider 6-digit PIN setup and account activation UI · verified@2026-12-10
src/lib/rider-access.ts · Server-only Bearer/rider account lookup, dashboard/assign/complete helpers · verified@2026-12-10
src/lib/payment-collection.ts · Collection method display helper (Cash/UPI delivery/online) · verified@2026-12-10
src/components/merchant/RegisteredRiderPicker.tsx · Merchant handover dropdown loading outlet active riders · verified@2026-12-10
supabase/migrations/018-023 · Cashfree methods/sandbox/prod, rider dashboard, collection, UPI auto-delivery · verified@2026-12-10
rider-app/app/src/main/java/com/burgerbudds/rider/MainActivity.kt · Android WebView host for /rider with persistent cookies and offline panel · verified@2026-12-10
rider-app/app/src/main/java/com/burgerbudds/rider/UrlPolicy.kt · HTTPS origin lock and external tel/Maps/UPI intent router · verified@2026-12-10
rider-app/app/src/test/java/com/burgerbudds/rider/UrlPolicyTest.kt · 3 JVM unit tests for WebView origin lock and intent routing · verified@2026-12-10
src/lib/menu-admin.ts · Menu image magic-bytes/URL checks, new-item & addon-group validators, catalog compat · verified@2026-12-11
src/lib/menu-image-upload.ts · Client canvas resize/compression + multipart upload helper to /api/menu/image · verified@2026-12-11
src/app/api/menu/image/route.ts · Staff-authorized image upload to Supabase Storage menu-images bucket · verified@2026-12-11
src/components/merchant/AddonGroupsEditor.tsx · Reusable merchant custom add-on groups and options editor UI · verified@2026-12-11
src/lib/location-search.ts · Pincode/locality outlet matcher + Mapbox/Nominatim geocoding fallback · verified@2026-12-11
tests/customer-audit-fixes.test.cjs · Unit & contract tests for geocoding, closed-store guards, ratings, customer nav · verified@2026-12-11
tests/order-tracking-outlet.test.cjs · Regression tests for order API outlet join and tracking outlet resolution · verified@2026-12-14
src/lib/qr-code.ts · Zero-dependency ISO/IEC 18004 QR matrix and SVG encoder (Byte mode, EC M) · verified@2026-12-14
src/lib/qr-lock.ts · QR outlet slug lock extraction, route redirect guards, and store QR URL helper · verified@2026-12-14
src/app/badagaon/route.ts · Direct /badagaon QR entry redirect to Badagaon menu with ?qr=1 lock · verified@2026-12-14
src/components/merchant/OutletQrCard.tsx · Merchant Store Controls QR preview with printable PNG poster and SVG download · verified@2026-12-14
src/components/layout/StoreAwareLinks.tsx · Client outlet-aware CTA/contact/radius links for static info pages · verified@2026-12-14
tests/qr-store-lock.test.cjs · Round-trip QR decode, /badagaon redirect, lock guard, and UI contract tests · verified@2026-12-14
