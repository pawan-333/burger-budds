# Lessons
2026-10-23 · Catalog reads assumed authored migrations were deployed → verify read-only schema first and test legacy rollout.
2026-10-23 · Two navigation entries shared /stores as key → keep route entries unique when adding change-outlet navigation.
2026-10-23 · An early return left unreachable TypeScript branches → remove obsolete fallback code and run typecheck immediately.
2026-10-23 · Test server used an unsupported build-directory variable → inspect next.config and use NEXT_BUILD_DIR.
2026-10-23 · Interrupted performance patch was not applied → inspect current diff before claiming a change or its validation.
2026-10-23 · Node write scripts contained invalid triple quotes → use valid JavaScript strings and syntax-check complex scripts.
2026-10-23 · Surgical effect replacement dropped a closing parenthesis → syntax/typecheck every hook edit before browser checks.
2026-10-24 · Resume only cleared pause while leaving manual closure → test resume from closed and paused states, not only already-open state.
2026-10-24 · Urgent local fix was pushed using older approval → require a fresh explicit git push request for every later push; default to localhost only.
2026-10-24 · Test regex slash escaped incorrectly inside generated JavaScript → avoid nested regex escaping or syntax-check the generated test before running it.

2026-10-24 · Map marker was confused with the GPS button icon → use the screenshot target to distinguish marker appearance from button action before proposing edits.

2026-10-24 · User flagged slow handling of a small fee update → change scoped outlet settings and dependent labels directly, honor no-test requests and explain any necessary total-calculation scope immediately.

2026-10-24 · Optional wallet dependency was skipped in quote but missed in order POST → trace and regression-test both quote and submission when fixing optional payment/loyalty dependencies.
2026-10-27 · latest Electron requires newer Node than system Node20 → check package engines and use bundled Node24 before desktop installs/builds.
2026-10-27 · ForEach-Object -Parallel rejects -ErrorAction → set ErrorActionPreference in parent and parallel block; fail before assembling missing chunks.
2026-10-27 · PowerShell script execution disabled on build PC → use Node build helper to invoke csc; do not alter system execution policy.
2026-10-27 · first EXE omitted brand icon → embed existing multi-resolution ICO and inspect icon extracted from built EXE.
2026-10-27 · .vercelignore supabase/ excluded src/lib/supabase and broke cloud build → anchor root-only exclusions (/supabase/) and verify cloud build before reporting deployment ready.
2026-10-27 · async session lookup added without updating handler test fixtures caused two test failures → mock session lookup in every extracted-handler test.
2026-10-30 · CueTill AGENTS belonged to another project → verify project identity against package.json and memory before applying paths.
2026-10-30 · Elevated hook test reused sandbox-owned temp repo and Git rejected ownership → create fixtures under the execution user; never broaden safe.directory.
2026-10-30 · rg received a literal wildcard filename on Windows → use rg -g filters or resolve the exact filename first.
2026-10-30 · new rider handlers assumed getSupabaseAdminClient was non-null → guard missing configuration before queries/RPCs and test503 behavior.
- 2026-11-02 · Reporter flag appended through npm test was treated as a filename; changed history whitelist also needed updating → put Node runner flags before filenames and review DTO privacy assertions when extending history.
- 2026-11-02 · Supabase db query --project-ref alone rejected before execution → use --linked --project-ref for Management API SQL; never use db push to bypass targeted migration execution.
- 2026-11-02 · Guest checkout CTA ignored selected payment method on desktop and mobile → verify guest and signed-in CTA wording whenever adding/changing payment modes; inspect both responsive controls without submitting an order.
2026-11-24 · referenced Address.area in the receipt before checking its type → verify the declared Address fields before rendering address data.
- 2026-11-24 · PR from a divergent worktree uploaded full current files over an older main base, reintroducing rider/Cashfree imports and failing Vercel; build PR file contents from the target base and apply only approved hunks.
2026-11-24 · Assumed auto-discount began at ₹199 free-delivery threshold; test failure caught it → keep the ₹199 delivery threshold distinct from ₹299 discount threshold in fixtures/assertions.
