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

## Free draft planning — 9 December follow-up

Emen/Evan can now select any member in the replacement planner, including members who already serve at the same time or have OFF/role/location conflicts. Draft and pending edits may be saved with unresolved issues; these issues are recorded and shown rather than rejected. The member's other assignments on the same day and assignments on other dates are visible. Each related task can be reassigned, with compatible suggestions based on the proposed arrangement and workload. Multiple changes save atomically via POST /api/schedule/plan; valid member/index bounds, manager-only access, revision checks and audit still apply. The guided swap UI also uses this draft planner.

Submission and approval still require resolving role, availability, overlap, empty-slot and multiple-transfer problems. Short inter-location travel can be acknowledged by Emen/Evan with an explanation; the exact member/position pair, actor and note persist in draft JSON and remain visible for Evan's review. Acknowledgement is optional when saving a draft. It cannot waive an overlapping or OFF/role conflict. Changing the associated assignments removes obsolete travel exceptions. Automatic generation remains strict.

Validation: all 24 existing regressions passed; SQLite and PostgreSQL/Zod scenarios cover saving an overlapping draft, finalization rejection while unresolved, unacknowledged/acknowledged travel, publishing an acknowledged tight leg unchanged, atomic rearrangement, revision protection, audit and published isolation. TypeScript and the optimized webpack build passed.

Local browser QA: December 6 Tamsir IR 1 SWITCHER changed EVAN to AGUS despite AGUS already serving MOI IR 1 simultaneously; draft revision 2 saved and displayed two overlap issues. AGUS was then replaced with ANDRE despite a 30-minute travel gap before MOI IR 2; revision 3 saved without travel acknowledgement. The planner displayed Andre's MOI IR 2/IR 4 duties and suggested replacements. Reassigning MOI IR 2 to EMEN saved revision 4, removed the travel warning and restored readiness for submission. These checks used isolated local fixtures. Live data and published production schedules were not changed by this follow-up.

## Readable schedule tables and visual review

Schedule details now default to a grouped table with one date block and one location/service/time block spanning its position rows. Tabel Bulanan presents dates across columns and roles down rows, with Tamsir/MOI side by side on wide screens. The same table components serve personal schedules; member rows highlight the signed-in member and show only teammates from their assigned sessions. Editable draft cells open the existing free planner; ordinary members have no edit controls. Location/session/search filtering retains original slot indices so edits target the correct assignment.

The edit dialog has separate Ganti Petugas and Tukar Petugas tabs. Swap mode offers left/right assignment selectors, a searchable partner selector, paired assignment cards and a clickable arrow, followed by before/after confirmation. Draft swaps use the free-plan endpoint, preserving intermediate-conflict editing.

Riwayat & Review compares the current draft against the published schedule, or the most recent generated baseline before first publication. Each audit version now shows real before/after member changes, actor and timestamp. Approval opens this review tab by default. The API reads immutable audit snapshots only for managers and returns compact diffs; member responses do not include snapshots, history or baseline data. Diff cards strip amounts and internal travel metadata. No schema migration is needed for this presentation change.

Verification: optimized webpack build/TypeScript; all 24 regression tests; assignment diff/history tests; SQLite and PostgreSQL/Zod scenarios including audit diff persistence and member privacy. Browser QA at desktop 1600px covered monthly location tables, editable cells, left/right EVAN–AGUS swap, saved history and Evan's initial approval view. An ANDRE fixture checked personal team visibility, highlighted own assignments and zero edit buttons. At 390px the daily table fits within 356px (document width 390px, no horizontal overflow); dates become section headings above three columns. Monthly tables scroll internally with sticky role labels. Filters were checked. Viewport overrides were reset. All QA used local fixtures; production schedules/passwords were untouched.
