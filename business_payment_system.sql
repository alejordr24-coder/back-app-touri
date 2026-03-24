-- =============================================
-- CUENTAS BANCARIAS DE EMPRESAS
-- =============================================

-- 1. TABLA DE CUENTAS BANCARIAS POR EMPRESA
CREATE TABLE IF NOT EXISTS business_bank_accounts (
    id SERIAL PRIMARY KEY,
    business_id INTEGER REFERENCES business(business_id) ON DELETE CASCADE,
    bank_name VARCHAR(100) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    account_holder VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) DEFAULT 'corriente', -- 'corriente', 'ahorro'
    currency VARCHAR(3) NOT NULL, -- 'VES', 'USD'
    payment_method VARCHAR(50) NOT NULL, -- 'transferencia', 'pago_movil', 'zelle', 'binance'
    phone_number VARCHAR(20), -- Para pago móvil
    identification_number VARCHAR(20), -- RIF/Cédula
    is_active BOOLEAN DEFAULT FALSE, -- Requiere aprobación del admin
    is_verified BOOLEAN DEFAULT FALSE, -- Verificada por admin
    verification_notes TEXT,
    verified_by INTEGER REFERENCES login(id),
    verified_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_business_account UNIQUE(business_id, bank_name, account_number, currency)
);

-- 2. ACTUALIZAR TABLA PAYMENTS PARA EMPRESAS
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS business_account_id INTEGER REFERENCES business_bank_accounts(id),
ADD COLUMN IF NOT EXISTS business_received_amount DECIMAL(15,2), -- Monto que recibe la empresa (sin comisión)
ADD COLUMN IF NOT EXISTS platform_fee DECIMAL(15,2), -- Comisión de la plataforma
ADD COLUMN IF NOT EXISTS platform_fee_percentage DECIMAL(5,4) DEFAULT 0.0500, -- 5% por defecto
ADD COLUMN IF NOT EXISTS business_verification_status VARCHAR(20) DEFAULT 'pending' CHECK (business_verification_status IN ('pending', 'received', 'confirmed', 'rejected')),
ADD COLUMN IF NOT EXISTS business_verification_date TIMESTAMP,
ADD COLUMN IF NOT EXISTS business_notes TEXT;

-- 3. TABLA DE COMISIONES DE LA PLATAFORMA
CREATE TABLE IF NOT EXISTS platform_commissions (
    id SERIAL PRIMARY KEY,
    payment_id INTEGER REFERENCES payments(id) ON DELETE CASCADE,
    business_id INTEGER REFERENCES business(business_id) ON DELETE CASCADE,
    commission_amount DECIMAL(15,2) NOT NULL,
    commission_percentage DECIMAL(5,4) NOT NULL,
    original_amount DECIMAL(15,2) NOT NULL,
    currency VARCHAR(3) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'collected', 'refunded')),
    collected_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. CONFIGURACIÓN DE COMISIONES POR TIPO DE SERVICIO
CREATE TABLE IF NOT EXISTS commission_settings (
    id SERIAL PRIMARY KEY,
    service_category VARCHAR(50),
    commission_percentage DECIMAL(5,4) NOT NULL,
    min_commission DECIMAL(15,2) DEFAULT 0,
    max_commission DECIMAL(15,2),
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentarios
COMMENT ON TABLE business_bank_accounts IS 'Cuentas bancarias de cada empresa para recibir pagos';
COMMENT ON COLUMN business_bank_accounts.is_active IS 'Si la cuenta está activa (aprobada por admin)';
COMMENT ON COLUMN business_bank_accounts.is_verified IS 'Si la cuenta fue verificada por el admin';
COMMENT ON COLUMN payments.business_account_id IS 'ID de la cuenta bancaria de la empresa que recibe';
COMMENT ON COLUMN payments.business_received_amount IS 'Monto neto que recibe la empresa';
COMMENT ON COLUMN payments.platform_fee IS 'Comisión que cobra la plataforma';
COMMENT ON TABLE platform_commissions IS 'Registro de comisiones cobradas a empresas';
COMMENT ON TABLE commission_settings IS 'Configuración de comisiones por categoría de servicio';

-- Índices
CREATE INDEX IF NOT EXISTS idx_business_bank_accounts_business ON business_bank_accounts(business_id);
CREATE INDEX IF NOT EXISTS idx_business_bank_accounts_active ON business_bank_accounts(is_active, is_verified);
CREATE INDEX IF NOT EXISTS idx_payments_business_account ON payments(business_account_id);
CREATE INDEX IF NOT EXISTS idx_platform_commissions_business ON platform_commissions(business_id);
CREATE INDEX IF NOT EXISTS idx_platform_commissions_status ON platform_commissions(status);

-- Trigger para actualizar updated_at
CREATE OR REPLACE FUNCTION update_business_bank_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_business_bank_accounts_updated_at 
BEFORE UPDATE ON business_bank_accounts 
FOR EACH ROW EXECUTE FUNCTION update_business_bank_accounts_updated_at();

-- Configuración inicial de comisiones
INSERT INTO commission_settings (service_category, commission_percentage, min_commission) VALUES
('belleza', 0.0800, 1.00),      -- 8% mínimo $1
('salud', 0.0500, 2.00),         -- 5% mínimo $2
('educación', 0.1000, 1.50),     -- 10% mínimo $1.50
('tecnología', 0.0700, 3.00),    -- 7% mínimo $3
('hogar', 0.0600, 1.00),         -- 6% mínimo $1
('eventos', 0.1200, 5.00),       -- 12% mínimo $5
('consultoría', 0.1500, 2.50),    -- 15% mínimo $2.50
('transporte', 0.0400, 0.50),     -- 4% mínimo $0.50
('default', 0.0500, 1.00)         -- 5% mínimo $1 por defecto
ON CONFLICT (service_category) DO NOTHING;
