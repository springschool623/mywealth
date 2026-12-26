-- CreateTable
CREATE TABLE "market_candles" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "symbol" TEXT NOT NULL,
    "display_name" TEXT NOT NULL,
    "market" TEXT NOT NULL,
    "currency_code" CHAR(3) NOT NULL,
    "candle_date" DATE NOT NULL,
    "open" DECIMAL(24,8) NOT NULL,
    "high" DECIMAL(24,8) NOT NULL,
    "low" DECIMAL(24,8) NOT NULL,
    "close" DECIMAL(24,8) NOT NULL,
    "volume" DECIMAL(24,8) NOT NULL,
    "source" TEXT NOT NULL,
    "fetched_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_candles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "market_daily_digests" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "digest_date" DATE NOT NULL,
    "market_breadth_up" INTEGER NOT NULL,
    "market_breadth_down" INTEGER NOT NULL,
    "market_breadth_flat" INTEGER NOT NULL,
    "avg_change_pct" DECIMAL(12,4) NOT NULL,
    "top_gainer_symbol" TEXT,
    "top_gainer_pct" DECIMAL(12,4),
    "top_loser_symbol" TEXT,
    "top_loser_pct" DECIMAL(12,4),
    "summary_text" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "as_of" TIMESTAMPTZ(6) NOT NULL,
    "created_at" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "market_daily_digests_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "market_candles_symbol_candle_date_idx" ON "market_candles"("symbol", "candle_date" DESC);

-- CreateIndex
CREATE UNIQUE INDEX "market_candles_symbol_candle_date_key" ON "market_candles"("symbol", "candle_date");

-- CreateIndex
CREATE UNIQUE INDEX "market_daily_digests_digest_date_key" ON "market_daily_digests"("digest_date");
