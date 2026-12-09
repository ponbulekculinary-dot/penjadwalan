# Unified availability and worship preferences

The member form now uses one entry point for worship selections, with a period selector:

- Per Bulan applies a required service whitelist to the whole month, or expands a preference to the month's Sundays.
- Per Minggu accepts 1–31 explicitly selected Sundays. Each selected service applies to each selected Sunday. It is not a recurring weekday rule.
- Per Sesi selects one date and one service.

The intent remains explicit: "Hanya bisa" is a hard availability limit, "Utamakan" is a soft preference, and "Tidak bisa" excludes the selected services. Leave and OFF rules retain precedence. Location changes remove selections for hidden locations; the API also refuses selections outside the supplied location.

POST /api/service-rules validates the entire batch before writing. It rejects locked months, invalid dates/services, duplicate preferences and conflicts with existing availability. A rejected date prevents the whole batch from being saved. PostgreSQL uses the existing shared mutation transaction; the legacy D1 adapter uses an atomic batch and existing database lock triggers.

Monthly limits retain the existing month_services representation. Dated limits use day_services and the existing services_json field; the scheduler enforces those limits during generation, assignment, swap, rotation and approval through isUnavailable. A partial unique index allows one dated service rule per member/date. Preferences retain the existing requests representation so older records and scoring remain compatible. No account, password, cash or existing schedule data is rewritten.

Validation: optimized Next.js webpack build and TypeScript; all 24 existing regressions; the same multi-date/constraint/lock scenario against SQLite and PostgreSQL through Zod/Prisma; browser submission of 3, 17 and 31 January 2027, followed by refresh confirming all three records persist; Tamsir-only checkbox groups; no horizontal overflow at 390px and 320px. Browser checks used a disposable local fixture database, not production records.

## Weekly OFF and schedule editing

OFF pada Minggu Tertentu presents the actual Sundays of the chosen month as numbered checkboxes. Members may select consecutive or separated weeks in one submission; OFF Satu Bulan remains a separate choice in the same form. Existing monthly locks still apply after generation. Locked-period guidance directs members to contact Emen for manual adjustments.

Member exchange submissions are removed from the form and the admin request panel. POST /api/exchanges returns 410 without writing; existing exchange history remains stored. The dashboard loads month locks from GET /api/availability-locks. Admin assignment swaps and rotations remain available.

Emen and Evan may assign, swap, and rotate members in draft or pending schedules. Every edit validates role, OFF/service limits, overlap, and travel constraints; increments the revision; and writes the existing audit trail. Pending edits remain pending and invalidate stale approval requests. Published assignments cannot be edited directly: Emen creates a revision, and the published schedule remains unchanged until Evan approves. Generate/revise/submit remain Emen-only; approve/reject remain Evan-only. Other members cannot edit or view drafts.

Additional validation passed: the requested OFF examples and both-editor lifecycle against SQLite and PostgreSQL through Zod/Prisma, including pending edits, stale approval rejection, rotation audit, published isolation, member denial and disabled exchange writes. Browser QA on the isolated local preview saved AYU OFF on 6 and 27 December 2026, generated/submitted as Emen, and changed the pending first-slot assignee from Melvern to Evan as Evan (revision 2 to 3, status still pending). No production records were changed.

## Guided editing UI — follow-up

The draft table no longer asks managers to select arbitrary rows. Each assignment has an explicit Ubah action. Its dialog supports replacing the member or choosing one other assignment for a swap; a two-assignment before/after confirmation precedes saving. Rotation remains validated in the backend but has no member-facing or manager selection toolbar. Invalid swap and save errors appear inside the open dialog. The review note label is generic so simulated reviews are not attributed to Evan.

Local browser QA generated a fresh December 2026 schedule and completed the guided swap of EVAN at Tamsir IR 1 with AGUS at MOI IR 1 (revision 1 to 2). The production build and TypeScript checks passed. The clean --demo-preview launcher starts a fresh local database without integration-test history.
