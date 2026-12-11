# Review and publication

Emen generates/edits a draft and submits it to Evan (`pending`). Evan reviews the full schedule and may request changes with a mandatory reason, or edit assignments. Evan's edits set a persisted review flag; he cannot approve his changes directly. He sends the revision with a mandatory explanation to Emen (`evan_revision`). Emen checks the before/after review and either requests further revisions with a reason or accepts and returns it to Evan (`pending`) for approval again.

Evan approval moves the unchanged reviewed version to Yusifa (`pending_final`), never publishing. This stage is read-only for Emen and Evan. Yusifa can give final approval and publish (`published`) or reject with a mandatory reason, returning to Emen's draft. That draft must pass Evan and Yusifa again. Published schedules remain immutable.

Status, version, actor and revision reason are stored in schedule audit snapshots. Revision/availability checks reject stale decisions. Members only receive the published snapshot.

YUSIFA is an approval-only identity, excluded from team generation and cash/member administration. New-account migration sets the owner-requested initial password and `must_change_password=true`, without overwriting an existing account. The normal Auth.js and business-API gates require a personal password before approval access.

Validation: regular regression suites; isolated PostgreSQL lifecycle, authorization, mandatory reasons, first-password gate, revision flag, rejection loop, member visibility and final-lock tests in schedule-final-postgres.test.ts; browser UI test on isolated local fixtures. No live approval or schedule generation is performed during deployment smoke tests.
