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
- 2026-10-27 user approved Electron portable Windows merchant app at https://www.burgerbudds.in/merchant; hosted online app, sandbox enabled, no web auth/payment edits. Build needs Node >=22.12; bundled Node24 available. Runtime download blocked; await retry or alternative approval.
- 2026-10-27 approved Edge launcher replaces blocked Electron delivery: fixed HTTPS merchant URL, separate LocalAppData/BurgerBudds/Merchant/EdgeProfile, no forwarded arguments or shell execution; installed Edge + .NET4 required. Launcher compiled and window observed.
- 2026-10-27 Cashfree Gate2 approved sandbox code + migration preparation only; main live domain blocked for test payments. Live DB apply/deploy/production activation require separate approval. Keys remain server-side; actual provider checkout not tested.
- 2026-10-27 user explicitly approved existing Burger Budds live migrations018/019; applied and permissions/guard checked. Treat appliedSQL immutable; do not apply other migrations. Preview-site/server-secret setup still authorized but not completed; real-money production mode not approved.
- 2026-10-27 approve-live authorizes production UPI, migration020 and deployment only to pawan-team1/burger-budds; owner separately approved temporary VercelCLI. No GitHub push, new project or unrelated changes. Keys owner will save directly in Vercel Production; never request secrets in chat.
- 2026-10-27 user supplied actual live credentials after prior blockers; authorized Production-only configuration/deployment completed. No Preview secret replication. Live UPI configenabled onwww.burgerbudds.in; credentials never store in memory. Subsequent key rotation must update Vercel secret + redeploy.
- 2026-10-30 approved project-only ECC hooks: pre-commit secret scan; pre-push typecheck/test/build. Local ecc.hooksRoot pins ECC2.2.3; update after plugin removal/upgrade. SessionStart already registered/trusted; actual firing unverified. Separate AGENTS correction subsequently approved and completed; workflow gates preserved.
- 2026-10-30 user approved internal rider dashboard: provisioned email/password, own assignments, call/map/COD due/history, delivery-only completion and registered merchant selection; manual flow preserved. Separate rider_accounts mapping and service-role RPC migration021 prepared only. External rider integrations remain out of scope; live DB/provision/deploy need separate approval.

2026-10-30 · rider login uses mobile + private six-digit PIN; disabled phone provider requires dedicated internal email identities through existing password provider. Only super-admin sets PIN and activates pre-provisioned mapping; no shared/bootstrap PIN retained.
- 2026-11-02 · Gate2 approved local UPI diagnosis + COD cash/UPI collection implementation; user selected localhost sandbox. Migration022 apply, fixtures and deployment remain separate gates.
- 2026-11-02 · User skipped sandbox UPI setup and explicitly approved migration022 application. Verified target fyhkxqygoqmllxjfybyt;022 applied after rollback-only temp tests, grants/RLS/guards postflight pass. No deployment/push/payment authorized by this step.
- 2026-11-02 · Owner confirmed rider PIN setup complete. Current UPI complaint is localhost Setup pending, not live checkout. Live config checked in isolated browser: enabled=true, mode=production; no real payment attempted. Earlier sandbox-only local choice remains until explicitly changed.
- 2026-11-02 · Explicit approve changed local UPI from sandbox-only to LIVE config using supplied CSV. Ignored local config appended securely; no existing env values read or keys displayed. No payment/order/deploy authorized or performed.
- 2026-11-15 · User approved rider Cash/UPI doorstep flow and asked to push/share rider page. Cashfree Order Pay QR implementation approved; migration023 authored but not applied. Push is authorized; deployment and migration application remain separate.
- 2026-11-15 · User approved migration023 + production deploy after rider route 404. Applied to verified DB after read-only preflight; service-only RPC, RLS and guards postflight passed. Vercel deployment READY and aliased to www.burgerbudds.in; public rider route HTTP 200. No payment initiated; Cashfree S2S eligibility unverified.
- 2026-11-24 user approved GST 0 on new orders, free delivery from ₹199, ₹9 handling, automatic 20% off at ₹299 capped at ₹80; no stacking, use the larger valid coupon or automatic offer; acceptance prints bill + KOT.
- 2026-11-24 live preflight found 3 active outlets, no polygons, and confirmed radius/JSONB fee columns; user approved direct transactional migration 024 because no remote history ledger exists. Postflight confirmed GST 0, radius 6km, free_above199, platform fee 9; base/per-km preserved. No db push.
- 2026-11-24 user approved publishing redacted app fixtures to the public repo; PR #1 merged after Vercel preview passed. Main commit 21d7d588 has Vercel success; migration 024 was directly applied because the remote migration ledger is absent.
2026-11-24 · User approved UPI only; card stays unavailable. No DB migration or live payment initiated.
- 2026-12-03 · User approved Option A for Badagaon (`burger-budds-badagaon-gwalior`): 20% automatic discount up to ₹100 on ₹299+ and disable legacy coupons (`FLAT129`, `BUDDS50`, `PARTY150`) only for Badagaon, visible across Menu strip/cart bar, Checkout Savings Corner/Bill Details, Track, and Merchant order view. Implemented in app pricing/DB layer without live DB DDL changes; Vinay Nagar & Tansen Nagar keep ₹80 cap and coupons. Applied cleanly to `origin/main` (`363c205`) without merging divergent `codex/rider-dashboard` rider commits.
- 2026-12-03 · User approved Option B + `approve live` for item click add-ons across all items/outlets: `server-db.ts` attaches the 4 standard add-on groups (`Addon Fries`, `Addon Shake`, `Addons`, `Addon Beverages`) without duplicating DB rows; `ItemDetailModal.tsx` enforces `max_select` (`1` radio-toggle, `2` checkbox cap) and optional 100-char cooking request synced to checkout/KOT `specialInstructions`.
