-- CreateTable
CREATE TABLE "backtest_runs" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "symbol" TEXT NOT NULL,
    "strategy_type" TEXT NOT NULL,
    "params_json" JSONB NOT NULL,
    "initial_capital" DECIMAL(24,8) NOT NULL,
    "final_equity" DECIMAL(24,8) NOT NULL,
    "total_return_pct" DECIMAL(12,4) NOT NULL,
    "max_drawdown_pct" DECIMAL(12,4) NOT NULL,
    "win_rate_pct" DECIMAL(8,4) NOT NULL,
    "profit_factor" DECIMAL(12,4),
    "total_trades" INTEGER NOT NULL,
    "engine_source" TEXT NOT NULL,
    "result_json" JSONB NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "backtest_runs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_subscriptions" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "plan_tier" TEXT NOT NULL DEFAULT 'FREE',
    "status" TEXT NOT NULL DEFAULT 'ACTIVE',
    "billing_cycle" TEXT NOT NULL DEFAULT 'MONTHLY',
    "max_accounts" INTEGER NOT NULL DEFAULT 5,
    "max_portfolios" INTEGER NOT NULL DEFAULT 2,
    "max_backtests_per_day" INTEGER NOT NULL DEFAULT 10,
    "ai_assistant_enabled" BOOLEAN NOT NULL DEFAULT true,
    "started_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "user_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "backtest_runs_user_id_created_at_idx" ON "backtest_runs"("user_id", "created_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "user_subscriptions_user_id_key" ON "user_subscriptions"("user_id");

-- AddForeignKey
ALTER TABLE "backtest_runs" ADD CONSTRAINT "backtest_runs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_subscriptions" ADD CONSTRAINT "user_subscriptions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
