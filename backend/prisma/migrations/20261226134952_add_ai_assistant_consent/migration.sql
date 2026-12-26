-- CreateTable
CREATE TABLE "ai_assistant_consents" (
    "id" UUID NOT NULL DEFAULT gen_random_uuid(),
    "user_id" UUID NOT NULL,
    "is_enabled" BOOLEAN NOT NULL DEFAULT false,
    "allow_cash_flow" BOOLEAN NOT NULL DEFAULT false,
    "allow_risk" BOOLEAN NOT NULL DEFAULT false,
    "allow_trading" BOOLEAN NOT NULL DEFAULT false,
    "provider_mode" TEXT NOT NULL DEFAULT 'LOCAL_RULE_ENGINE',
    "consented_at" TIMESTAMPTZ(6),
    "revoked_at" TIMESTAMPTZ(6),
    "updated_at" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "ai_assistant_consents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "ai_assistant_consents_user_id_key" ON "ai_assistant_consents"("user_id");

-- AddForeignKey
ALTER TABLE "ai_assistant_consents" ADD CONSTRAINT "ai_assistant_consents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
