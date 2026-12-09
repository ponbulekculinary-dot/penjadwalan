# Unified availability and worship preferences

The member form now uses one entry point for worship selections, with a period selector:

- Per Bulan applies a required service whitelist to the whole month, or expands a preference to the month's Sundays.
- Per Minggu accepts 1–31 explicitly selected Sundays. Each selected service applies to each selected Sunday. It is not a recurring weekday rule.
- Per Sesi selects one date and one service.

The intent remains explicit: "Hanya bisa" is a hard availability limit, "Utamakan" is a soft preference, and "Tidak bisa" excludes the selected services. Leave and OFF rules retain precedence. Location changes remove selections for hidden locations; the API also refuses selections outside the supplied location.

POST /api/service-rules validates the entire batch before writing. It rejects locked months, invalid dates/services, duplicate preferences and conflicts with existing availability. A rejected date prevents the whole batch from being saved. PostgreSQL uses the existing shared mutation transaction; the legacy D1 adapter uses an atomic batch and existing database lock triggers.

Monthly limits retain the existing month_services representation. Dated limits use day_services and the existing services_json field; the scheduler enforces those limits during generation, assignment, swap, rotation and approval through isUnavailable. A partial unique index allows one dated service rule per member/date. Preferences retain the existing requests representation so older records and scoring remain compatible. No account, password, cash or existing schedule data is rewritten.

Validation: optimized Next.js webpack build and TypeScript; all 24 existing regressions; the same multi-date/constraint/lock scenario against SQLite and PostgreSQL through Zod/Prisma; browser submission of 3, 17 and 31 January 2027, followed by refresh confirming all three records persist; Tamsir-only checkbox groups; no horizontal overflow at 390px and 320px. Browser checks used a disposable local fixture database, not production records.
