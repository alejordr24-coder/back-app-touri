-- =============================================
-- TABLAS PARA TRANSFERENCIA BANCARIA
-- =============================================

-- 1. ACTUALIZAR TABLA PAYMENTS PARA TRANSFERENCIA
ALTER TABLE payments 
ADD COLUMN IF NOT EXISTS bank_name VARCHAR(100),
ADD COLUMN IF NOT EXISTS account_number VARCHAR(50),
ADD COLUMN IF NOT EXISTS account_holder VARCHAR(100),
ADD COLUMN IF NOT EXISTS reference_number VARCHAR(100),
ADD COLUMN IF NOT EXISTS payment_date TIMESTAMP,
ADD COLUMN IF NOT EXISTS confirmed_by INTEGER REFERENCES login(id),
ADD COLUMN IF NOT EXISTS confirmed_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS rejected_by INTEGER REFERENCES login(id),
ADD COLUMN IF NOT EXISTS rejected_at TIMESTAMP,
ADD COLUMN IF NOT EXISTS rejection_reason TEXT,
ADD COLUMN IF NOT EXISTS admin_notes TEXT;

-- 2. TABLA DE CUENTAS BANCARIAS DISPONIBLES
CREATE TABLE IF NOT EXISTS bank_accounts (
    id SERIAL PRIMARY KEY,
    bank_name VARCHAR(100) NOT NULL,
    account_number VARCHAR(50) NOT NULL,
    account_holder VARCHAR(100) NOT NULL,
    account_type VARCHAR(20) DEFAULT 'corriente', -- 'corriente', 'ahorro'
    bank_code VARCHAR(10),
    identification_number VARCHAR(20),
    phone_number VARCHAR(20),
    country VARCHAR(2) DEFAULT 'VE', -- Código de país
    is_active BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Comentarios para las nuevas columnas
COMMENT ON COLUMN payments.bank_name IS 'Nombre del banco donde se realizó la transferencia';
COMMENT ON COLUMN payments.account_number IS 'Número de cuenta del cliente';
COMMENT ON COLUMN payments.account_holder IS 'Titular de la cuenta';
COMMENT ON COLUMN payments.reference_number IS 'Número de referencia de la transferencia';
COMMENT ON COLUMN payments.payment_date IS 'Fecha en que se realizó la transferencia';
COMMENT ON COLUMN payments.confirmed_by IS 'ID del admin que confirmó el pago';
COMMENT ON COLUMN payments.confirmed_at IS 'Fecha de confirmación del pago';
COMMENT ON COLUMN payments.rejected_by IS 'ID del admin que rechazó el pago';
COMMENT ON COLUMN payments.rejected_at IS 'Fecha de rechazo del pago';
COMMENT ON COLUMN payments.rejection_reason IS 'Motivo del rechazo del pago';
COMMENT ON COLUMN payments.admin_notes IS 'Notas adicionales del admin';

COMMENT ON TABLE bank_accounts IS 'Cuentas bancarias disponibles para transferencias';

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_payments_bank_transfer ON payments(payment_method, status);
CREATE INDEX IF NOT EXISTS idx_payments_confirmed_by ON payments(confirmed_by);
CREATE INDEX IF NOT EXISTS idx_payments_rejected_by ON payments(rejected_by);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_country ON bank_accounts(country);
CREATE INDEX IF NOT EXISTS idx_bank_accounts_active ON bank_accounts(is_active);

-- Trigger para actualizar updated_at en bank_accounts
CREATE OR REPLACE FUNCTION update_bank_accounts_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_bank_accounts_updated_at 
BEFORE UPDATE ON bank_accounts 
FOR EACH ROW EXECUTE FUNCTION update_bank_accounts_updated_at();

-- Datos iniciales para cuentas bancarias de Venezuela
INSERT INTO bank_accounts (
    bank_name, 
    account_number, 
    account_holder, 
    account_type, 
    bank_code, 
    identification_number, 
    phone_number
) VALUES
-- Banco Provincial
('Banco Provincial', '0102-1234-5678-9012345678', 'LoginApp C.A.', 'corriente', '0102', 'V-12345678', '0414-1234567'),
-- Banco Mercantil
('Banco Mercantil', '0105-9876-5432-1098765432', 'LoginApp C.A.', 'corriente', '0105', 'V-87654321', '0424-9876543'),
-- Banco Venezuela
('Banco de Venezuela', '0104-2468-1357-9024681357', 'LoginApp C.A.', 'ahorro', '0104', 'V-13579246', '0412-2468135'),
-- Banesco
('Banesco', '0134-1122-3344-5566778899', 'LoginApp C.A.', 'corriente', '0134', 'V-11223344', '0416-1122334'),
-- Banco Exterior
('Banco Exterior', '0115-5566-7788-9900112233', 'LoginApp C.A.', 'ahorro', '0115', 'V-55667788', '0426-5566778')
ON CONFLICT DO NOTHING;
