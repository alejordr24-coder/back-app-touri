-- =============================================
-- ACTUALIZAR TABLA PAYMENTS PARA BINANCE
-- =============================================

-- Agregar columnas para Binance
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS binance_order_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS binance_transaction_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS binance_refund_id VARCHAR(255),
ADD COLUMN IF NOT EXISTS binance_expire_time TIMESTAMP,
ADD COLUMN IF NOT EXISTS binance_fee DECIMAL(15,2);

-- Índices para Binance
CREATE INDEX IF NOT EXISTS idx_payments_binance_order ON payments(binance_order_id);
CREATE INDEX IF NOT EXISTS idx_payments_binance_transaction ON payments(binance_transaction_id);
CREATE INDEX IF NOT EXISTS idx_payments_binance_refund ON payments(binance_refund_id);
CREATE INDEX IF NOT EXISTS idx_payments_binance_expire ON payments(binance_expire_time);

-- Comentarios
COMMENT ON COLUMN payments.binance_order_id IS 'ID de la orden de Binance Pay';
COMMENT ON COLUMN payments.binance_transaction_id IS 'ID de la transacción de Binance';
COMMENT ON COLUMN payments.binance_refund_id IS 'ID del reembolso de Binance';
COMMENT ON COLUMN payments.binance_expire_time IS 'Fecha de expiración de la orden';
COMMENT ON COLUMN payments.binance_fee IS 'Comisión de Binance (aprox 1%)';
