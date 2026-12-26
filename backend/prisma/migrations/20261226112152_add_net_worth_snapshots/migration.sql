-- CreateTable
CREATE TABLE "net_worth_snapshots" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "snapshot_date" DATE NOT NULL,
    "reporting_currency" CHAR(3) NOT NULL,
    "cash_total" DECIMAL(24,8) NOT NULL,
    "manual_assets_total" DECIMAL(24,8) NOT NULL,
    "portfolio_total" DECIMAL(24,8) NOT NULL DEFAULT 0,
    "liabilities_total" DECIMAL(24,8) NOT NULL,
    "net_worth" DECIMAL(24,8) NOT NULL,
    "bucket_breakdown" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "net_worth_snapshots_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "net_worth_snapshots_user_id_snapshot_date_idx" ON "net_worth_snapshots"("user_id", "snapshot_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "net_worth_snapshots_user_id_snapshot_date_reporting_currenc_key" ON "net_worth_snapshots"("user_id", "snapshot_date", "reporting_currency");

-- AddForeignKey
ALTER TABLE "net_worth_snapshots" ADD CONSTRAINT "net_worth_snapshots_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
