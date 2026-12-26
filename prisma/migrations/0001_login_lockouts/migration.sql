-- CreateTable
CREATE TABLE "login_lockouts" (
    "email_hash" TEXT NOT NULL,
    "failures" INTEGER NOT NULL,
    "window_ends" TIMESTAMP(3) NOT NULL,
    "locked_until" TIMESTAMP(3),

    CONSTRAINT "login_lockouts_pkey" PRIMARY KEY ("email_hash")
);

