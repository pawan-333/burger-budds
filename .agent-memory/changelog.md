# Running task checklist
2026-10-23 · memory creation · documentation only; actual stack and paused status recorded.

## Current state
- [x] Read PLAN.md fully during initial implementation.
- [x] Commit phase implementations 0,1,2,3,4,9,5 (latest adbb1eb).
- [x] Reproduce missing-catalog runtime error using read-only public query.
- [x] Add narrow legacy-menu fallback and normalize database errors (uncommitted).
- [x] Combine duplicate /stores nav entry (uncommitted).
- [x] Remove unreachable local status code causing TypeScript errors (uncommitted).
- [x] Pass typecheck and 13 targeted tests; API/outlet smoke responses 200.
- [x] Prepare scoped commit for validated bug/latency fixes; preserve unrelated user edits.
- [x] Apply approved latency fix: parallel menu reads, per-render deduplication, visible non-overlapping polling, loading UI.
- [x] Warm /stores and both outlet APIs HTTP 200 at ~1.2s; browser locator-to-menu navigation verified.
- [ ] Clean temporary build config/output only within explicitly approved scope.
- [ ] Broader phases stay paused until user resumes them.

## Files in active bug-fix scope
server-db.ts, GlobalHeader.tsx, orders/[id]/status/route.ts, menu-schema-compat.test.cjs, progress.md.
Approved performance scope implemented: OrderMenuClient.tsx, server-db.ts, global/store/outlet loading boundaries.

2026-10-23 · responsiveness fix validated by typecheck/13 tests/browser; production build passed.

2026-10-23 · approved Tansen Nagar outlet creation · migration 014, progress.md; data-only Supabase insert, no merchant account.

2026-10-23 · user-approved Tansen Nagar manager provisioning · login and single-outlet membership verified; no credentials retained.

2026-10-23 · merchant radius label uses outlet record; commit/push requested · merchant/page.tsx and existing admin radius edits.

2026-10-24 · user-approved Badagaon hours 11:00–21:30 daily; accepting orders enabled · migration015, progress.md; 5 boundary checks passed.

2026-10-24 · approved merchant Pause/Resume repair · api/menu, merchant/page, outlet-controls tests; 7 controls + 9 order tests/typecheck passed; build pending.

2026-10-24 · merchant control build passed; 0df8f77 was pushed before user clarified local-only scope. No further pushes authorized. Next: run newest validation build on localhost for user testing.

2026-10-24 · actual Chrome localhost controls verified: Pause/CLOSED then Resume/OPEN; stale tab reload fixed radius label. No push.

2026-10-24 · radius report investigated: Chrome manager session denied /admin; Badagaon currently 10km. Await intended radius/admin login; no app changes or push.

2026-10-24 · user-confirmed Badagaon radius 6km saved · migration016, local API and real merchant screen verified; no push.

2026-10-24 · mobile GPS quick fix explicitly authorized with push · geolocation.ts, AddressModal, StoreFinder, geolocation tests; 18 focused tests, typecheck/build pass; mobile browser with simulated outlet GPS opens correct store and enables deliverable pin confirmation. Localhost updated; push authorized.

2026-10-24 · approved delivery dot → yellow/green pin + white center · DeliveryMap, progress/memory; typecheck/build pass; browser drag/zone recheck verified; push requested.

2026-10-24 · approved Badagaon delivery rule INR 349+/FREE, below INR 349 flat INR 29 · migration017, checkout, cart/price, progress/memory; DB saved; no tests/build/browser checks per user; no push.

2026-10-24 · fresh user request to commit/push the Badagaon delivery-fee and checkout fix; no additional tests requested or run.

2026-10-24 · COD order fix: skip wallet lookup when coins off · orders route, order-placement tests, progress/memory; 22 tests + typecheck pass; no real order or push.

2026-10-24 · approved manual rider name/mobile handover + customer tracking contact · merchant/status/track, order-rider helper and status tests; 29 tests/typecheck pass; no live order or push.

2026-10-24 · fresh commit/push authorization for pending COD fix and rider handover feature; source already covered by 29 focused tests/typecheck.
2026-12-05 · Replaced merchant kitchen alarm with loud Happy Bell tone (`order-alert.ts`, `merchant/page.tsx`, `order-alert.test.cjs`), added ServiceWorker/Notification API alerts on incoming placed orders, wakeLock, title blink & vibrate loop; verified typecheck, 40+29 tests, and next build (25/25 routes) on `main`.
2026-12-05 · Fixed 80mm thermal KOT & Customer Bill printing (`globals.css`, `print-receipt.ts`, `merchant/page.tsx`, `print-receipt.test.cjs`): separate price-free KOT + Customer Bill auto-cut slips, pitch-black `@page { size: 80mm auto; margin: 0; }`, `Print KOT`/`Print Bill`/`KOT + Bill` buttons; verified typecheck, 40+32 tests, and next build (25/25 routes) on `main`.
2026-12-07 · Ported and upgraded Windows Merchant Electron desktop app onto `main` (`desktop/main.cjs`, `desktop/updater.cjs`, `desktop/package.json`, `desktop/security.test.cjs`, `package.json`): switched to Electron `41.7.1` (Node `20.18.0`), enabled `TRUSTED_ORIGIN`-only `notifications` permission, added `Update` menu (`Update Website & Software`, `Ctrl+U`: HTTP cache clear preserving cookies + HTTPS/SHA-512 GitHub Releases updater), removed stale `burger-budds` junction loop, built `Burger-Budds-Merchant-1.0.0-x64.exe` + `Burger-Budds-Merchant-Setup-1.0.0-x64.exe` + `latest.yml`; verified 6/6 desktop tests, ASAR contents, `latest.yml` SHA-512, and EXE startup.
2026-12-10 · Ported `/rider` dashboard, `/admin/riders`, rider APIs, Cashfree COD UPI QR, and `018`–`023` migration files from `codex/rider-dashboard` onto `main` while preserving Happy Bell, 80mm KOT/Bill, `024`, and uncommitted `desktop/` Electron edits. Verified `tsc --noEmit`, 104/104 unit tests, 6/6 desktop tests, `next build` (28/28 routes), and local `next start` from `D:\My project\Burger Budds home delivery` (`/rider`, `/admin/riders`, `/merchant` 200; `/api/rider/orders` 401 `private, no-store`). No live DB writes, live rider PIN/UPI flow, or git push.
2026-12-10 · Built native Android Rider APK (`rider-app/Burger-Budds-Rider.apk`, `com.burgerbudds.rider` v1.0.0) using existing cached JDK 21 + Android SDK (`Cuetill-main\.cache`); Kotlin WebView (`MainActivity.kt`, `UrlPolicy.kt`), yellow `#f7ce0c` box icon with Burger Budds logo + `#3b5630` bike (`mipmap-*` + adaptive icon), offline retry panel, external `tel:`/Maps/UPI routing. Verified `testDebugUnitTest` (3/3), `assembleDebug` (`41 tasks`), `aapt2 dump badging`, and `apksigner verify` (v2 true); no physical Android device attached (`adb devices` empty) and no `git push`.
2026-12-10 · Fixed Rider `Show UPI QR` flow (`cashfree.ts`, `cashfree-orders.ts`, `api/rider/orders/[id]/payment/route.ts`, `rider/page.tsx`, `tests/{cashfree,delivery-payment}.test.cjs`): fresh session UUID idempotency key, ISO UTC expiry, raw base64 QR normalization, safe `CashfreePaymentError`/`CashfreeApiError` status mapping, non-S2S hosted Cashfree UPI Checkout fallback, inline order-card alerts, and `?paymentReturn=1` back button. Verified `next build` (28/28 routes), `tsc --noEmit`, and 107/107 mocked tests; live Cashfree S2S/hosted checkout and `git push` pending.
2026-12-11 · Fixed Outlet Open/Close bugs and added IST timing editor (`access.ts`, `outlet-hours.ts`, `api/menu/route.ts`, `merchant/page.tsx`, `outlet-controls.test.cjs`): switched toggle from `!outletStatus.open` to `!outlet.is_open` with explicit close-reason display, added Bearer auth + `Cache-Control: no-store` on `/api/menu`, `"24:00"` close support, `status: 'paused'` recovery, and validated `timings` (`HH:MM`) editor. Verified `next build` (28/28), `tsc --noEmit`, and 143/143 mocked tests across 16 files; live merchant save and `git push` pending.
2026-12-11 · Added Menu & Stock Add Item, Image Upload, and Add-ons management (`menu-admin.ts`, `menu-image-upload.ts`, `api/menu/image/route.ts`, `api/menu/route.ts`, `AddonGroupsEditor.tsx`, `merchant/page.tsx`, `MenuItemCard.tsx`, `ItemDetailModal.tsx`, `menu-management.test.cjs`, `outlet-controls.test.cjs`): staff-checked `menu-images` bucket upload with magic-bytes validation + client compression/previews, `create_item`/`update_item` (`image_url` + `outletSlug` fix)/`save_addons` with `PGRST205` fallback + `009` central sync, and customer `/logo.png` fallback. Verified `next build` (28/28), `tsc --noEmit`, and 147/147 mocked tests across 17 files; live Supabase Storage upload/customer UI and `git push` pending.
2026-12-11 · Fixed customer-side bugs #1–#7 and removed `/merchant` links from customer UI (`location-search.ts`, `api/locations/route.ts`, `StoreFinder.tsx`, `AppContext.tsx`, `OrderMenuClient.tsx`, `MenuItemCard.tsx`, `ItemDetailModal.tsx`, `checkout/[cartId]/page.tsx`, `seed-data.ts`, `GlobalHeader.tsx`, `GlobalFooter.tsx`, `track/page.tsx`, `track/[orderId]/page.tsx`, `tests/customer-audit-fixes.test.cjs`): added outlet/Nominatim geocoding fallback + input styling, closed-outlet cart/checkout guards, hydrated outlet isolation (`SEED_ITEMS` leak fix) + `/logo.png` upsell fallback + broken Unsplash URL fix, `rating >= 4.0` modal guard, dynamic filter/offer copy, and customer nav/tracking cleanup. Verified `tsc --noEmit`, 32/32 + 40/40 mocked tests, and `next build` (28/28 routes); live browser verification & `git push` pending.
2026-12-14 · Fixed order tracking page showing Vinay Nagar (`SEED_OUTLET.name`) for Badagaon orders (`src/types/database.ts`, `src/app/api/orders/route.ts`, `src/app/track/[orderId]/page.tsx`, `tests/order-tracking-outlet.test.cjs`): joined public `outlet` summary on orders API responses and resolved dynamic outlet name/menu links on tracking page with `prev.outlet` preservation across status changes. Verified `tsc --noEmit`, 36/36 mocked tests, and `next build` (28/28 routes); live browser verification & `git push` pending.
2026-12-14 · Added Badagaon exclusive QR (`/badagaon` -> `/order/burger-budds-badagaon-gwalior?qr=1`), session outlet lock (`qr-lock.ts`, `AppContext`, `GlobalHeader`, `GlobalFooter`, `OrderMenuClient`, `checkout`, `track`, `StoreFinder`, `StoreLocatorContent`, `StoreAwareLinks`, `about`/`faqs`/`gallery`/`contact`), Merchant printable QR card (`OutletQrCard.tsx`), ISO-18004 QR generator (`qr-code.ts`), and `public/qr/badagaon-order-qr.{svg,png}` (`tests/qr-store-lock.test.cjs`). Verified 12/12 tests, `tsc --noEmit`, and `next build` (29/29 routes); live mobile QR scan & `git push` pending.
