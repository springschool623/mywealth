-- CreateTable
CREATE TABLE "trading_strategies" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "market_focus" TEXT,
    "checklist_template" JSONB NOT NULL DEFAULT '[]',
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trading_strategies_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trades" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "account_id" UUID,
    "strategy_id" UUID,
    "mode" TEXT NOT NULL,
    "status" TEXT NOT NULL,
    "symbol" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "direction" TEXT NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "quantity" DECIMAL(24,8) NOT NULL,
    "entry_price" DECIMAL(24,8) NOT NULL,
    "exit_price" DECIMAL(24,8),
    "stop_loss" DECIMAL(24,8),
    "take_profit" DECIMAL(24,8),
    "fees" DECIMAL(24,8) NOT NULL DEFAULT 0,
    "planned_risk_amount" DECIMAL(24,8),
    "net_pnl" DECIMAL(24,8),
    "r_multiple" DECIMAL(12,4),
    "opened_at" TIMESTAMPTZ(6) NOT NULL,
    "closed_at" TIMESTAMPTZ(6),
    "entry_reason" TEXT,
    "exit_reason" TEXT,
    "deleted_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trades_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_reviews" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "trade_id" UUID NOT NULL,
    "pre_trade_checklist" JSONB NOT NULL DEFAULT '[]',
    "emotion_before" TEXT,
    "emotion_after" TEXT,
    "followed_plan" BOOLEAN,
    "discipline_score" INTEGER,
    "lesson_learned" TEXT,
    "reviewed_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "trade_reviews_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "mistake_tags" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "description" TEXT,
    "is_system" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mistake_tags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trade_mistake_tags" (
    "trade_id" UUID NOT NULL,
    "mistake_tag_id" UUID NOT NULL,

    CONSTRAINT "trade_mistake_tags_pkey" PRIMARY KEY ("trade_id","mistake_tag_id")
);

-- CreateTable
CREATE TABLE "playbook_notes" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "strategy_id" UUID,
    "title" TEXT NOT NULL,
    "note_type" TEXT NOT NULL,
    "content_md" TEXT NOT NULL,
    "tags" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "is_pinned" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "playbook_notes_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "playbook_trade_links" (
    "playbook_note_id" UUID NOT NULL,
    "trade_id" UUID NOT NULL,

    CONSTRAINT "playbook_trade_links_pkey" PRIMARY KEY ("playbook_note_id","trade_id")
);

-- CreateTable
CREATE TABLE "risk_profiles" (
    "user_id" UUID NOT NULL,
    "max_trading_allocation_pct" DECIMAL(8,4) NOT NULL DEFAULT 10,
    "max_risk_per_trade_pct" DECIMAL(8,4) NOT NULL DEFAULT 0.5,
    "max_portfolio_drawdown_pct" DECIMAL(8,4) NOT NULL DEFAULT 10,
    "max_daily_loss_pct" DECIMAL(8,4) NOT NULL DEFAULT 2,
    "max_consecutive_losses" INTEGER NOT NULL DEFAULT 3,
    "default_paper_capital" DECIMAL(24,8) NOT NULL DEFAULT 100000000,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "risk_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "risk_rules" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "rule_type" TEXT NOT NULL,
    "threshold_value" DECIMAL(24,8) NOT NULL,
    "scope" TEXT NOT NULL DEFAULT 'REAL',
    "is_enabled" BOOLEAN NOT NULL DEFAULT true,
    "description" TEXT,
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "risk_rules_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "risk_alerts" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "risk_rule_id" UUID,
    "trade_id" UUID,
    "severity" TEXT NOT NULL,
    "alert_type" TEXT NOT NULL,
    "message" TEXT NOT NULL,
    "context_json" JSONB NOT NULL DEFAULT '{}',
    "acknowledged_at" TIMESTAMPTZ(6),
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "risk_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "trading_strategies_user_id_idx" ON "trading_strategies"("user_id");

-- CreateIndex
CREATE INDEX "trades_user_id_mode_status_closed_at_idx" ON "trades"("user_id", "mode", "status", "closed_at" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "trade_reviews_trade_id_key" ON "trade_reviews"("trade_id");

-- CreateIndex
CREATE UNIQUE INDEX "mistake_tags_user_id_name_key" ON "mistake_tags"("user_id", "name");

-- CreateIndex
CREATE INDEX "playbook_notes_user_id_note_type_idx" ON "playbook_notes"("user_id", "note_type");

-- CreateIndex
CREATE INDEX "risk_rules_user_id_idx" ON "risk_rules"("user_id");

-- CreateIndex
CREATE INDEX "risk_alerts_user_id_acknowledged_at_idx" ON "risk_alerts"("user_id", "acknowledged_at");

-- AddForeignKey
ALTER TABLE "trading_strategies" ADD CONSTRAINT "trading_strategies_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trades" ADD CONSTRAINT "trades_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trades" ADD CONSTRAINT "trades_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "financial_accounts"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trades" ADD CONSTRAINT "trades_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "trading_strategies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_reviews" ADD CONSTRAINT "trade_reviews_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_reviews" ADD CONSTRAINT "trade_reviews_trade_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "mistake_tags" ADD CONSTRAINT "mistake_tags_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_mistake_tags" ADD CONSTRAINT "trade_mistake_tags_trade_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "trade_mistake_tags" ADD CONSTRAINT "trade_mistake_tags_mistake_tag_id_fkey" FOREIGN KEY ("mistake_tag_id") REFERENCES "mistake_tags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playbook_notes" ADD CONSTRAINT "playbook_notes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playbook_notes" ADD CONSTRAINT "playbook_notes_strategy_id_fkey" FOREIGN KEY ("strategy_id") REFERENCES "trading_strategies"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playbook_trade_links" ADD CONSTRAINT "playbook_trade_links_playbook_note_id_fkey" FOREIGN KEY ("playbook_note_id") REFERENCES "playbook_notes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playbook_trade_links" ADD CONSTRAINT "playbook_trade_links_trade_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_profiles" ADD CONSTRAINT "risk_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_rules" ADD CONSTRAINT "risk_rules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_risk_rule_id_fkey" FOREIGN KEY ("risk_rule_id") REFERENCES "risk_rules"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "risk_alerts" ADD CONSTRAINT "risk_alerts_trade_id_fkey" FOREIGN KEY ("trade_id") REFERENCES "trades"("id") ON DELETE SET NULL ON UPDATE CASCADE;
