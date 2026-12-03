# Burger Budds file index
Verified from targeted source inspection on 2026-10-23; working tree includes uncommitted fixes.
PLAN.md · implementation source of truth; task IDs and order · verified@2026-10-23
progress.md · phase history, defaults, remaining work; not proof of validation · verified@2026-10-23
package.json · Next.js 15.5.27, React 19.3, TypeScript, Tailwind, Supabase; scripts · verified@2026-10-23
src/lib/server-db.ts · getMenuBundle, parallel catalog reads, per-render cache; legacy fallback · verified@2026-10-23
src/types/database.ts · outlet/menu/order types; read relevant slices only · verified@2026-10-23
src/lib/outlet-hours.ts · India-time schedule and manual-pause checks · verified@2026-10-23
src/lib/access.ts · scoped server authorization; new and legacy memberships · verified@2026-10-23
src/lib/pricing.ts · server totals, outlet auto-discount rules (Badagaon max 100), tax and fees · verified@2026-12-03
src/lib/wallet.ts · server-side available coins minus reservations · verified@2026-10-23
src/context/AppContext.tsx · customer outlet/cart/auth/address state; sensitive · verified@2026-10-23
src/components/layout/GlobalHeader.tsx · navigation; duplicate stores link fixed locally · verified@2026-10-23
src/components/menu/OrderMenuClient.tsx · menu/realtime; visible guarded 15s polling · verified@2026-10-23
src/app/api/menu/route.ts · public menu GET, authorized merchant PATCH · verified@2026-10-23
src/app/api/orders/route.ts · order validation, identity, atomic RPC call · verified@2026-10-23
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
src/app/track/[orderId]/page.tsx · reads assigned rider contact for customer call link · verified@2026-10-24
desktop/main.cjs · sandboxed hosted merchant desktop, origin guard and recovery · verified@2026-10-27
desktop/MerchantLauncher.cs + build-edge.cjs · Edge app launcher and Windows C# build · verified@2026-10-27
desktop/merchant.ico · 6-resolution existing brand logo; build-edge embeds via win32icon · verified@2026-10-27
src/lib/cashfree*.ts + api/payments/cashfree · sandbox checkout/HMAC/owned reconciliation · verified@2026-10-27
docs/cashfree-sandbox.md · exact change list, staged setup, tests and limits · verified@2026-10-27
docs/cashfree-live.md · production UPI scope/state, secure env setup, target and validation · verified@2026-10-27
src/lib/supabase/refresh-fetch.ts · refresh dedupe, shared429 cooldown, no persisted tokens · verified@2026-10-27
.githooks/pre-commit · ECC staged secret scan; redacts matches; local ecc.hooksRoot · verified@2026-10-30
.githooks/pre-push · requires and enables typecheck/test/build via ECC; stops on failure · verified@2026-10-30
.githooks/.gitattributes · LF endings for Windows Git hook execution · verified@2026-10-30
AGENTS.md · Burger Budds map, workflow gates, safety and verification rules; ECC hooks · verified@2026-10-30
src/app/rider/page.tsx · mobile rider login, assignments, delivery confirmation and history · verified@2026-10-30
src/lib/rider-access.ts · verified account/outlet scope, minimal DTOs, private errors · verified@2026-10-30
src/app/api/rider/ · private order list and bearer-auth completion via RPC · verified@2026-10-30
src/app/api/riders/route.ts · merchant outlet-authorized registered rider options · verified@2026-10-30
src/components/merchant/RegisteredRiderPicker.tsx · scoped handover selection; manual fallback · verified@2026-10-30
supabase/migrations/021_rider_dashboard.sql · APPLIED account mapping; completion extended by022 · verified@2026-11-02
tests/rider.test.cjs · mocked rider/API isolation, errors, payload and handover regression · verified@2026-10-30
docs/rider-dashboard.md · exact files, activation, checks/limits, rollback, AGENTS proposal · verified@2026-10-30
src/lib/rider-login.ts · normalized mobile to private Auth identity · verified@e4b8724
src/app/api/admin/riders/route.ts · super-admin PIN setup and activation · verified@e4b8724
src/app/admin/riders/page.tsx · saved rider private PIN form · verified@e4b8724
src/lib/payment-collection.ts · collection labels; cash declaration vs verified UPI · verified@2026-11-02
src/app/api/rider/orders/[id]/payment/route.ts · assigned rider Cashfree QR and payment reconciliation · verified@2026-11-15
supabase/migrations/022_delivery_collection.sql · APPLIED collection RPCs/guards; immutable · verified@2026-11-02
docs/delivery-collection.md · exact inventory, sandbox setup, DB gates and checks · verified@2026-11-02
supabase/migrations/023_rider_upi_auto_delivery.sql · APPLIED atomic verified-rider-UPI auto-delivery RPC · verified@2026-11-15
tests/delivery-collection-preflight.sql · read-only live schema snapshot · verified@2026-11-02
tests/delivery-collection-postflight.sql · read-only022 grants/RLS/guard checks · verified@2026-11-02
tests/delivery-collection-db.test.sql · synthetic pg_temp collection regressions · verified@2026-11-02
tests/run-delivery-collection-db-check.ps1 · pre022 rollback-only fixture harness · verified@2026-11-02
src/app/checkout/[cartId]/page.tsx · UPI readiness and guest desktop/mobile payment CTA · verified@2026-11-02
supabase/migrations/024_set_all_outlet_delivery_radius_and_free_delivery.sql · outlet radius/threshold · applied@2026-11-24; no history ledger
src/app/api/payments/cashfree/ · readiness/session; status + webhook verification · verified@5bbe41c
src/components/payments/CashfreePayment.tsx · UPI checkout/status UI · verified@5bbe41c
src/lib/cashfree.ts · config/readiness/signature helpers · verified@5bbe41c
src/lib/cashfree-orders.ts · owned order/session/reconciliation · verified@5bbe41c
src/lib/cashfree-checkout.ts · Cashfree browser checkout · verified@5bbe41c
