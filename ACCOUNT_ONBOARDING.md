# Initial member login

The owner authorized initializing the fourteen existing member accounts with `Password123`. Usernames are case insensitive. Migration `202612030001_initial_password_change` only initializes accounts whose password hash is null, uses a separate random salt for each member, and marks each initialized account as requiring a password change. Existing personal passwords are preserved.

Before the change, the home page renders only the password form and sign-out button. Every business API checks the database flag inside its transaction and refuses access until the password is changed. This does not depend on browser state or dismissing a message.

The new password must contain 8–256 characters, differ from the current password, and cannot be `Password123`. The form requires confirmation. On success the password flag is cleared and the credential version is incremented atomically. All sessions with an older version become invalid, including other sessions created with the initial password. The member signs in again using the new password. Later changes remain available in the Account menu and also revoke old sessions.

Verification:

- `npm run build` (or `npm run build -- --webpack` when local Turbopack process restrictions prevent a build).
- `npm test` for existing scheduling/API regressions.
- After a successful build, `npm run test:initial-password` starts a disposable local PostgreSQL cluster and a local Next.js server. It checks migration preservation, API restrictions, validation, credential version changes, actual Auth.js sign-in, forced page, CSRF rejection, revocation of concurrent sessions, rejection of the old password, and access after sign-in with the new password. It does not connect to a remote database or modify a real member password.

Deploy uses the existing Vercel migration-before-build command. This initializes member credentials only; no demo schedules, cash or availability records are imported.
