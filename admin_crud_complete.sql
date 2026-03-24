-- =============================================
-- TABLAS ADICIONALES PARA CRUD COMPLETO DE ADMIN
-- =============================================

-- 1. TABLA DE PAGOS DE LA APP (ADMIN PAGA POR LA APP)
CREATE TABLE IF NOT EXISTS app_payments (
    id SERIAL PRIMARY KEY,
    payment_type VARCHAR(50) NOT NULL, -- 'app_subscription', 'api_usage', 'premium_features', etc.
    amount DECIMAL(10,2) NOT NULL,
    payment_method VARCHAR(50) NOT NULL, -- 'credit_card', 'bank_transfer', 'paypal', etc.
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    description TEXT,
    transaction_id VARCHAR(255),
    billing_period VARCHAR(20) DEFAULT 'monthly', -- 'monthly', 'yearly', 'one_time'
    next_billing_date DATE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABLA DE CONFIGURACIÓN DE PLANES DE LA APP
CREATE TABLE IF NOT EXISTS app_plans (
    id SERIAL PRIMARY KEY,
    plan_name VARCHAR(50) NOT NULL,
    description TEXT,
    monthly_price DECIMAL(10,2) NOT NULL,
    yearly_price DECIMAL(10,2) NOT NULL,
    features JSONB, -- Características del plan
    max_businesses INTEGER, -- Límite de negocios permitidos
    max_users INTEGER, -- Límite de usuarios
    api_calls_limit INTEGER, -- Límite de llamadas a API
    is_active BOOLEAN DEFAULT true,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. TABLA DE SUSCRIPCIONES DE LA APP (ADMIN)
CREATE TABLE IF NOT EXISTS app_subscriptions (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER REFERENCES login(id) ON DELETE CASCADE,
    plan_id INTEGER REFERENCES app_plans(id) ON DELETE RESTRICT,
    subscription_status VARCHAR(20) DEFAULT 'active' CHECK (subscription_status IN ('active', 'cancelled', 'expired', 'suspended')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    auto_renew BOOLEAN DEFAULT true,
    last_payment_id INTEGER REFERENCES app_payments(id),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 4. TABLA DE USO DE LA APP (MÉTRICAS)
CREATE TABLE IF NOT EXISTS app_usage_metrics (
    id SERIAL PRIMARY KEY,
    metric_date DATE NOT NULL,
    total_businesses INTEGER DEFAULT 0,
    total_users INTEGER DEFAULT 0,
    total_reservations INTEGER DEFAULT 0,
    total_payments DECIMAL(12,2) DEFAULT 0.00,
    api_calls_made INTEGER DEFAULT 0,
    storage_used_mb DECIMAL(10,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_metric_date UNIQUE(metric_date)
);

-- 5. TABLA DE FACTURAS DEL ADMIN
CREATE TABLE IF NOT EXISTS admin_invoices (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER REFERENCES login(id) ON DELETE CASCADE,
    invoice_number VARCHAR(50) UNIQUE NOT NULL,
    invoice_date DATE NOT NULL,
    due_date DATE NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    tax_amount DECIMAL(10,2) DEFAULT 0.00,
    total_amount DECIMAL(10,2) NOT NULL,
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'overdue', 'cancelled')),
    payment_id INTEGER REFERENCES app_payments(id),
    items JSONB, -- Detalles de la factura
    notes TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 6. TABLA DE NOTIFICACIONES DEL ADMIN
CREATE TABLE IF NOT EXISTS admin_notifications (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER REFERENCES login(id) ON DELETE CASCADE,
    title VARCHAR(255) NOT NULL,
    message TEXT NOT NULL,
    notification_type VARCHAR(50) NOT NULL, -- 'payment_due', 'low_stock', 'system_alert', etc.
    is_read BOOLEAN DEFAULT false,
    priority VARCHAR(20) DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'urgent')),
    action_url VARCHAR(255),
    expires_at TIMESTAMP,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 7. TABLA DE BACKUPS DEL SISTEMA
CREATE TABLE IF NOT EXISTS system_backups (
    id SERIAL PRIMARY KEY,
    backup_name VARCHAR(255) NOT NULL,
    backup_type VARCHAR(50) NOT NULL, -- 'full', 'incremental', 'database_only'
    file_path VARCHAR(500),
    file_size_mb DECIMAL(10,2),
    backup_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    status VARCHAR(20) DEFAULT 'completed' CHECK (status IN ('pending', 'completed', 'failed', 'restoring')),
    created_by INTEGER REFERENCES login(id),
    description TEXT
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_app_payments_status ON app_payments(payment_status);
CREATE INDEX IF NOT EXISTS idx_app_payments_type ON app_payments(payment_type);
CREATE INDEX IF NOT EXISTS idx_app_payments_date ON app_payments(created_at);
CREATE INDEX IF NOT EXISTS idx_app_plans_active ON app_plans(is_active);
CREATE INDEX IF NOT EXISTS idx_app_subscriptions_admin ON app_subscriptions(admin_id);
CREATE INDEX IF NOT EXISTS idx_app_subscriptions_status ON app_subscriptions(subscription_status);
CREATE INDEX IF NOT EXISTS idx_app_usage_metrics_date ON app_usage_metrics(metric_date);
CREATE INDEX IF NOT EXISTS idx_admin_invoices_admin ON admin_invoices(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_invoices_status ON admin_invoices(status);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_admin ON admin_notifications(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_notifications_read ON admin_notifications(is_read);
CREATE INDEX IF NOT EXISTS idx_system_backups_date ON system_backups(backup_date);

-- Triggers para actualizar timestamps
CREATE TRIGGER update_app_payments_updated_at BEFORE UPDATE ON app_payments
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_app_plans_updated_at BEFORE UPDATE ON app_plans
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_app_subscriptions_updated_at BEFORE UPDATE ON app_subscriptions
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_admin_invoices_updated_at BEFORE UPDATE ON admin_invoices
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- DATOS INICIALES DE PLANES
-- =============================================

-- Insertar planes por defecto
INSERT INTO app_plans (plan_name, description, monthly_price, yearly_price, features, max_businesses, max_users, api_calls_limit) 
VALUES 
    ('Básico', 'Plan básico para pequeños negocios', 29.99, 299.99, 
     '{"reservations": true, "payments": true, "basic_analytics": true, "email_support": true}', 
     10, 50, 1000),
    ('Profesional', 'Plan profesional para negocios en crecimiento', 79.99, 799.99, 
     '{"reservations": true, "payments": true, "advanced_analytics": true, "priority_support": true, "api_access": true}', 
     50, 200, 10000),
    ('Empresarial', 'Plan empresarial sin límites', 199.99, 1999.99, 
     '{"reservations": true, "payments": true, "premium_analytics": true, "dedicated_support": true, "full_api": true, "white_label": true}', 
     -1, -1, -1)
ON CONFLICT DO NOTHING;

-- =============================================
-- VISTAS ÚTILES
-- =============================================

-- Vista de resumen de pagos
CREATE OR REPLACE VIEW payment_summary AS
SELECT 
    payment_type,
    COUNT(*) as total_count,
    COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_count,
    COALESCE(SUM(amount), 0) as total_amount,
    COALESCE(SUM(CASE WHEN payment_status = 'completed' THEN amount END), 0) as completed_amount,
    DATE_TRUNC('month', created_at) as month
FROM app_payments 
GROUP BY payment_type, DATE_TRUNC('month', created_at);

-- Vista de inventario con alertas
CREATE OR REPLACE VIEW inventory_alerts AS
SELECT 
    item_id,
    item_name,
    category,
    quantity,
    min_stock,
    unit_price,
    status,
    CASE 
        WHEN quantity = 0 THEN 'SIN STOCK - URGENTE'
        WHEN quantity <= min_stock THEN 'STOCK BAJO - REORDENAR'
        ELSE 'OK'
    END as alert_level
FROM admin_inventory 
WHERE quantity <= min_stock OR quantity = 0
ORDER BY quantity ASC;
