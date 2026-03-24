-- =============================================
-- ACTUALIZAR TABLA PAYMENTS PARA PAYPAL
-- =============================================

-- Agregar columnas para PayPal
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS paypal_order_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS paypal_capture_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS refund_id VARCHAR(255);

-- Comentarios para las nuevas columnas
COMMENT ON COLUMN payments.paypal_order_id IS 'ID de la orden en PayPal';
COMMENT ON COLUMN payments.paypal_capture_id IS 'ID de la captura del pago en PayPal';
COMMENT ON COLUMN payments.refund_id IS 'ID del reembolso en PayPal';

-- Actualizar constraint para incluir paypal_order_id
ALTER TABLE payments DROP CONSTRAINT IF EXISTS payments_stripe_payment_intent_id_key;
ALTER TABLE payments ADD CONSTRAINT payments_paypal_order_id_key UNIQUE (paypal_order_id);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_payments_paypal_order_id ON payments(paypal_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_paypal_capture_id ON payments(paypal_capture_id);
CREATE INDEX IF NOT EXISTS idx_payments_refund_id ON payments(refund_id);
