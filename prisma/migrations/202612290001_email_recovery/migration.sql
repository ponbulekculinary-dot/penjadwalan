-- Additive only. Existing users, schedules, availability and approvals stay unchanged.
CREATE TABLE "recovery_emails" (
    "member" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "verified_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "recovery_emails_pkey" PRIMARY KEY ("member")
);
CREATE UNIQUE INDEX "recovery_emails_email_key" ON "recovery_emails"("email");
CREATE TABLE "recovery_challenges" (
    "member" TEXT NOT NULL,
    "purpose" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "secret_hash" TEXT NOT NULL,
    "password_version" INTEGER NOT NULL,
    "issued_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "window_start" TIMESTAMP(3) NOT NULL,
    "send_count" INTEGER NOT NULL,
    "consumed" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "recovery_challenges_pkey" PRIMARY KEY ("member","purpose")
);

ALTER TABLE "recovery_emails" ADD CONSTRAINT "recovery_emails_member_fkey" FOREIGN KEY ("member") REFERENCES "users"("name") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "recovery_challenges" ADD CONSTRAINT "recovery_challenges_member_fkey" FOREIGN KEY ("member") REFERENCES "users"("name") ON DELETE CASCADE ON UPDATE CASCADE;
