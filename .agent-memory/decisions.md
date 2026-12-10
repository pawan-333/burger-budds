# Decisions and current scope
- This repository is Burger Budds, not CueTill. Preserve its actual Next.js/React stack.
- PLAN.md is the implementation specification; progress.md records work and limits.
- Phase sequence: 0,1,2,3,4(+12.1/12.2),9(+12.3/12.12),5,6,7,8,remaining12,11.
- User paused broad phase work. Later authorized runtime/duplicate-navigation and latency fixes only.
- User go after memory creation approved the pending responsiveness fix; broader phases remain paused.
- Phase commits exist for 0,1,2,3,4,9,5. These are implementations, not fully verified completed phases.
- Remaining phases: 6,7,8,remaining12,11, plus recorded incomplete tasks in earlier phases.
- Phase 10 ON HOLD: outlet placeholder fields/toggle only; no POS or rider integration.
- Cashfree sandbox/mock is required; implementation still pending. Do not add Razorpay integration.
- Brand collects money; track franchise payout per outlet. No invented commission.
- Coins shared brand-wide; price override requires brand permission; outlet offers need approval.
- Radius-based delivery with distance fees; all-veg presentation, other diet types supported in model.
- Outlet-specific data comes from records; never invent contact, hours, FSSAI or credentials.
- No live schema writes have been performed during this work; applied schema must be verified separately.
- User-provided AGENTS.md introduces scope/decision gates; roles run inline, no extra agent discussions.
- AGENTS.md contains CueTill/Vite/React18 facts that conflict with verified Burger Budds source.
- Preserve existing user edits and propose AGENTS.md corrections; never silently rewrite it.
- Tansen Nagar outlet added as active/closed. User later authorized manager provisioning; login verified. No menu copying.
- User confirmed Badagaon daily hours 11:00–21:30 India time on 2026-10-24; data applied, manual closure remains supported.

- 2026-10-24 user rule: fix and verify locally first. Push to GitHub only after a fresh explicit git push request; earlier approvals do not authorize later fixes.
- 2026-10-24 user confirmed Badagaon delivery radius 6km; saved and browser/API verified, other outlet settings unchanged.

- 2026-10-24 user set Badagaon free delivery from INR 349, otherwise flat INR 29 across its zone; no per-km surcharge. User explicitly requested no tests for this task.

- 2026-10-24 user approved only manual rider handover name/mobile and customer tracking display. Persist in existing atomic status-event note; no external rider integration or schema change.
- 2026-12-05 user approved replacing merchant order alarm tone with attached Happy Bell synth (compressor + boost + waveshaper, 1900ms loop, vibration, title blink) + browser/SW notifications for new orders, committed and pushed directly to `main`.
- 2026-12-05 user approved 80mm thermal receipt fix (`Option A`: separate auto-cut KOT without prices + Customer Bill): pitch-black `@page { size: 80mm auto; margin: 0; }` CSS, `.thermal-page-break` between slips, `Print KOT`/`Print Bill`/`KOT + Bill` buttons.
- 2026-12-07 user approved Option 1 for native Windows Merchant EXE: standalone Electron `41.7.1` (Node `v20.18.0` compatible) building sequential Portable + NSIS one-click Setup `.exe` (`latest.yml`), `TRUSTED_ORIGIN`-only `"notifications"` permission, zero preload/IPC bridge, and native `Update` menu (`Ctrl+U`) clearing HTTP cache (keeping login cookies) + verifying GitHub Releases HTTPS & SHA-512 before launching installer.
- 2026-12-10 user approved Option A: surgically port `/rider`, `/admin/riders`, rider APIs, Cashfree delivery QR/reconciliation, and `018`–`023` migration SQL files from `codex/rider-dashboard` onto `main`, preserving Happy Bell, 80mm KOT/Bill, `024`, and uncommitted `desktop/` Electron work; no live DB runs and no git push.
- 2026-12-10 user approved Option A for native Rider Android APK (`rider-app/`, `com.burgerbudds.rider`): Kotlin WebView wrapper pinned to `https://www.burgerbudds.in/rider`, yellow (`#f7ce0c`) box icon with `public/logo.png` + `#3b5630` delivery bike, built locally using existing `D:\My project\Cuetill-main\.cache\{jdk21,android-sdk}` without extra system installs.
- 2026-12-10 user approved Option A for Rider `Show UPI QR` failure: fix `/orders/sessions` idempotency key, UTC expiry, and base64 QR normalization; add hosted Cashfree UPI Checkout (`paymentSessionId`) fallback when S2S rejects; render inline card alerts and `?paymentReturn=1` return button.
- 2026-12-11 user approved Option A for Outlet Open/Close audit & merchant timing feature (`access.ts`, `outlet-hours.ts`, `api/menu/route.ts`, `merchant/page.tsx`, `outlet-controls.test.cjs`): toggle `!outlet.is_open` directly with live status reason, pass Bearer auth + `no-store`, support `"24:00"` close, and add IST `timings` editor (syncing `opening_hours` only if already populated).
- 2026-12-11 user approved Option A for Menu & Stock management (`menu-admin.ts`, `menu-image-upload.ts`, `api/menu/image/route.ts`, `api/menu/route.ts`, `AddonGroupsEditor.tsx`, `merchant/page.tsx`, `MenuItemCard.tsx`, `ItemDetailModal.tsx`, `menu-management.test.cjs`): Add Item, raster image upload to `menu-images` bucket with client resize/dual preview + `/logo.png` customer fallback, and custom Add-ons editor with insert-before-delete + legacy/`009` schema sync.
- 2026-12-11 user approved Option A (fixes #1-#7) from live customer-side audit + removing `/merchant` links from customer UI (`location-search.ts`, `api/locations`, `StoreFinder`, `AppContext`, `OrderMenuClient`, `MenuItemCard`, `ItemDetailModal`, `checkout`, `seed-data`, `GlobalHeader`, `GlobalFooter`, `track`): Nominatim/outlet geocoding fallback, closed-outlet cart/checkout guard, hydrated outlet menu isolation (`SEED_ITEMS` removed), unrated `rating >= 4.0` modal guard, and clean customer nav/tracking; local verification only unless push requested.
