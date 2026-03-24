-- =============================================
-- MEJORAS PARA TRANSFERENCIA BANCARIA VENEZUELA
-- =============================================

-- 1. TABLA DE TASAS DE CAMBIO
CREATE TABLE IF NOT EXISTS exchange_rates (
    id SERIAL PRIMARY KEY,
    from_currency VARCHAR(3) NOT NULL, -- 'USD', 'VES'
    to_currency VARCHAR(3) NOT NULL,   -- 'USD', 'VES'
    rate DECIMAL(15,6) NOT NULL,       -- Tasa de cambio
    source VARCHAR(50) DEFAULT 'manual', -- 'bcv', 'parallel', 'manual'
    valid_from TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    valid_until TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(from_currency, to_currency, valid_from)
);

-- 2. ACTUALIZAR TABLA PAYMENTS CON MEJORAS
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS original_currency VARCHAR(3) DEFAULT 'VES',
ADD COLUMN IF NOT EXISTS original_amount DECIMAL(15,2),
ADD COLUMN IF NOT EXISTS exchange_rate DECIMAL(15,6),
ADD COLUMN IF NOT EXISTS converted_amount DECIMAL(15,2),
ADD COLUMN IF NOT EXISTS payment_proof_url VARCHAR(500), -- URL del comprobante
ADD COLUMN IF NOT EXISTS verification_status VARCHAR(20) DEFAULT 'pending' CHECK (verification_status IN ('pending', 'verified', 'rejected')),
ADD COLUMN IF NOT EXISTS verification_notes TEXT,
ADD COLUMN IF NOT EXISTS bank_verification_date TIMESTAMP,
ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(100), -- ID de transacción bancaria
ADD COLUMN IF NOT EXISTS payment_method_type VARCHAR(20) DEFAULT 'transfer' CHECK (payment_method_type IN ('transfer', 'mobile_payment', 'cash_deposit'));

-- 3. TABLA DE VERIFICACIÓN BANCARIA
CREATE TABLE IF NOT EXISTS bank_verifications (
    id SERIAL PRIMARY KEY,
    payment_id INTEGER REFERENCES payments(id) ON DELETE CASCADE,
    admin_id INTEGER REFERENCES login(id) ON DELETE SET NULL,
    verification_method VARCHAR(50) NOT NULL, -- 'bank_app', 'sms', 'email', 'manual'
    bank_account_checked VARCHAR(100), -- Cuenta bancaria revisada
    verification_result VARCHAR(20) NOT NULL, -- 'confirmed', 'not_found', 'insufficient_funds', 'wrong_amount'
    verification_details TEXT,
    bank_balance_snapshot DECIMAL(15,2), -- Saldo capturado (opcional)
    verification_screenshot_url VARCHAR(500), -- Captura de pantalla del app
    verified_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    notes TEXT
);

-- 4. CONFIGURACIÓN DE MÉTODOS DE PAGO VENEZUELA
CREATE TABLE IF NOT EXISTS payment_methods_config (
    id SERIAL PRIMARY KEY,
    method_name VARCHAR(50) NOT NULL, -- 'transfer', 'pago_movil', 'zelle', 'binance'
    currency VARCHAR(3) NOT NULL,    -- 'VES', 'USD'
    is_active BOOLEAN DEFAULT TRUE,
    requires_verification BOOLEAN DEFAULT TRUE,
    max_amount DECIMAL(15,2),
    fee_percentage DECIMAL(5,4) DEFAULT 0,
    description TEXT,
    country VARCHAR(2) DEFAULT 'VE',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentarios para nuevas columnas
COMMENT ON COLUMN payments.original_currency IS 'Moneda original del pago (USD o VES)';
COMMENT ON COLUMN payments.original_amount IS 'Monto original en la moneda original';
COMMENT ON COLUMN payments.exchange_rate IS 'Tasa de cambio utilizada';
COMMENT ON COLUMN payments.converted_amount IS 'Monto convertido a la moneda base';
COMMENT ON COLUMN payments.payment_proof_url IS 'URL del comprobante de pago subido';
COMMENT ON COLUMN payments.verification_status IS 'Estado de verificación bancaria';
COMMENT ON COLUMN payments.verification_notes IS 'Notas de la verificación';
COMMENT ON COLUMN payments.bank_verification_date IS 'Fecha en que se verificó en el banco';
COMMENT ON COLUMN payments.transaction_id IS 'ID de transacción bancaria';
COMMENT ON COLUMN payments.payment_method_type IS 'Tipo: transferencia, pago móvil, depósito';

COMMENT ON TABLE exchange_rates IS 'Tasas de cambio para conversiones USD/VES';
COMMENT ON TABLE bank_verifications IS 'Registro de verificaciones bancarias';
COMMENT ON TABLE payment_methods_config IS 'Configuración de métodos de pago disponibles';

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_exchange_rates_valid ON exchange_rates(valid_from, valid_until);
CREATE INDEX IF NOT EXISTS idx_payments_verification ON payments(verification_status, payment_method);
CREATE INDEX IF NOT EXISTS idx_payments_currency ON payments(original_currency, currency);
CREATE INDEX IF NOT EXISTS idx_bank_verifications_payment ON bank_verifications(payment_id);
CREATE INDEX IF NOT EXISTS idx_payment_methods_config ON payment_methods_config(is_active, currency);

-- Trigger para actualizar updated_at en exchange_rates
CREATE OR REPLACE FUNCTION update_exchange_rates_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_exchange_rates_updated_at 
BEFORE UPDATE ON exchange_rates 
FOR EACH ROW EXECUTE FUNCTION update_exchange_rates_updated_at();

-- Datos iniciales para tasas de cambio (ejemplo)
INSERT INTO exchange_rates (from_currency, to_currency, rate, source, valid_until) VALUES
('USD', 'VES', 36.50, 'parallel', '2024-12-31 23:59:59'),
('VES', 'USD', 0.0274, 'parallel', '2024-12-31 23:59:59')
ON CONFLICT (from_currency, to_currency, valid_from) DO NOTHING;

-- Configuración de métodos de pago para Venezuela
INSERT INTO payment_methods_config (method_name, currency, is_active, requires_verification, max_amount, fee_percentage, description) VALUES
('transferencia_bancaria', 'VES', true, true, 10000000, 0.0000, 'Transferencia bancaria tradicional'),
('pago_movil', 'VES', true, true, 5000000, 0.0150, 'Pago móvil Venezuela'),
('zelle', 'USD', true, true, 1000, 0.0500, 'Zelle - Estados Unidos'),
('binance_pay', 'USD', true, false, 500, 0.0100, 'Binance Pay - Criptomonedas'),
('transferencia_usd', 'USD', true, true, 5000, 0.0000, 'Transferencia USD cuenta internacional')
ON CONFLICT DO NOTHING;

-- Vista para ver pagos con conversiones
CREATE OR REPLACE VIEW payments_with_conversion AS
SELECT 
    p.*,
    CASE 
        WHEN p.original_currency != p.currency THEN 
            CONCAT('Convertido de ', p.original_amount, ' ', p.original_currency, ' a ', p.converted_amount, ' ', p.currency, ' (tasa: ', p.exchange_rate, ')')
        ELSE NULL
    END as conversion_info,
    pmc.method_name,
    pmc.fee_percentage
FROM payments p
LEFT JOIN payment_methods_config pmc ON pmc.method_name = p.payment_method;
