-- CreateTable
CREATE TABLE "market_sync_configs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "interval_minutes" INTEGER NOT NULL DEFAULT 60,
    "sync_market_prices" BOOLEAN NOT NULL DEFAULT true,
    "sync_fx_rates" BOOLEAN NOT NULL DEFAULT true,
    "volatility_alert_threshold_pct" DECIMAL(8,4) NOT NULL DEFAULT 3.0,
    "last_run_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "market_sync_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_sync_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID,
    "trigger_type" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "market_symbols_synced" INTEGER NOT NULL DEFAULT 0,
    "fx_rates_synced" INTEGER NOT NULL DEFAULT 0,
    "market_source" TEXT,
    "fx_source" TEXT,
    "volatility_alerts" JSONB NOT NULL DEFAULT '[]',
    "error_message" TEXT,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finished_at" TIMESTAMPTZ(6),

    CONSTRAINT "market_sync_runs_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "market_sync_configs_user_id_key" ON "market_sync_configs"("user_id");

-- CreateIndex
CREATE INDEX "market_sync_runs_started_at_idx" ON "market_sync_runs"("started_at" DESC);

-- CreateIndex
CREATE INDEX "market_sync_runs_user_id_started_at_idx" ON "market_sync_runs"("user_id", "started_at" DESC);

-- AddForeignKey
ALTER TABLE "market_sync_configs" ADD CONSTRAINT "market_sync_configs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "market_sync_runs" ADD CONSTRAINT "market_sync_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
