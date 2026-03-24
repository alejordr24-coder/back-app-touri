-- =============================================
-- ACTUALIZAR TABLA PAYMENTS PARA STRIPE
-- =============================================

-- Agregar columnas para Stripe
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS stripe_payment_intent_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS stripe_charge_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS stripe_refund_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS stripe_customer_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS stripe_payment_method_id VARCHAR(255);

-- Índices para Stripe
CREATE INDEX IF NOT EXISTS idx_payments_stripe_intent ON payments(stripe_payment_intent_id);
CREATE INDEX IF NOT EXISTS idx_payments_stripe_charge ON payments(stripe_charge_id);
CREATE INDEX IF NOT EXISTS idx_payments_stripe_refund ON payments(stripe_refund_id);

-- Comentarios
COMMENT ON COLUMN payments.stripe_payment_intent_id IS 'ID del Payment Intent de Stripe';
COMMENT ON COLUMN payments.stripe_charge_id IS 'ID del Charge de Stripe';
COMMENT ON COLUMN payments.stripe_refund_id IS 'ID del Refund de Stripe';
COMMENT ON COLUMN payments.stripe_customer_id IS 'ID del Customer de Stripe';
COMMENT ON COLUMN payments.stripe_payment_method_id IS 'ID del Payment Method de Stripe';
