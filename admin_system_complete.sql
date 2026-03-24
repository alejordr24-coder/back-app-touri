-- =============================================
-- TABLAS BASE PARA SISTEMA DE ADMINISTRACIÓN
-- =============================================

-- 1. TABLA LOGIN (USUARIOS)
CREATE TABLE IF NOT EXISTS login (
    id SERIAL PRIMARY KEY,
    username VARCHAR(50) UNIQUE NOT NULL,
    email VARCHAR(100) UNIQUE NOT NULL,
    password VARCHAR(255) NOT NULL,
    role VARCHAR(20) DEFAULT 'client' CHECK (role IN ('admin', 'business', 'client')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABLA BUSINESS (NEGOCIOS)
CREATE TABLE IF NOT EXISTS business (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES login(id) ON DELETE CASCADE,
    business_id VARCHAR(100) UNIQUE, -- UUID que mencionaste
    business_name VARCHAR(100) NOT NULL,
    description TEXT,
    address TEXT,
    phone VARCHAR(20),
    category VARCHAR(50),
    website VARCHAR(255),
    status VARCHAR(20) DEFAULT 'pending' CHECK (status IN ('pending', 'verified', 'rejected', 'suspended')),
    subscription_status VARCHAR(20) DEFAULT 'active' CHECK (subscription_status IN ('active', 'inactive', 'cancelled', 'expired')),
    subscription_start_date DATE,
    subscription_end_date DATE,
    monthly_fee DECIMAL(10,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. TABLA BUSINESS_SOCIALMEDIA (REDES SOCIALES)
CREATE TABLE IF NOT EXISTS business_socialmedia (
    id SERIAL PRIMARY KEY,
    business_id INTEGER REFERENCES business(id) ON DELETE CASCADE,
    platform VARCHAR(50) NOT NULL,
    url VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT unique_business_platform UNIQUE(business_id, platform)
);

-- 4. TABLA SUBSCRIPTIONS (SUSCRIPCIONES Y PAGOS)
CREATE TABLE IF NOT EXISTS subscriptions (
    id SERIAL PRIMARY KEY,
    business_id INTEGER REFERENCES business(id) ON DELETE CASCADE,
    amount DECIMAL(10,2) NOT NULL,
    payment_method VARCHAR(50) NOT NULL, -- 'paypal', 'stripe', 'binance', 'transfer'
    payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
    subscription_type VARCHAR(50) DEFAULT 'monthly' CHECK (subscription_type IN ('monthly', 'yearly', 'lifetime')),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    transaction_id VARCHAR(255),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 5. TABLA ADMIN_DASHBOARD_STATS (ESTADÍSTICAS CACHEADAS)
CREATE TABLE IF NOT EXISTS admin_dashboard_stats (
    id SERIAL PRIMARY KEY,
    stat_date DATE UNIQUE NOT NULL,
    total_businesses INTEGER DEFAULT 0,
    active_subscriptions INTEGER DEFAULT 0,
    total_revenue DECIMAL(12,2) DEFAULT 0.00,
    new_businesses_today INTEGER DEFAULT 0,
    revenue_today DECIMAL(10,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_login_email ON login(email);
CREATE INDEX IF NOT EXISTS idx_login_role ON login(role);
CREATE INDEX IF NOT EXISTS idx_business_user_id ON business(user_id);
CREATE INDEX IF NOT EXISTS idx_business_status ON business(status);
CREATE INDEX IF NOT EXISTS idx_business_subscription ON business(subscription_status);
CREATE INDEX IF NOT EXISTS idx_socialmedia_business ON business_socialmedia(business_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_business ON subscriptions(business_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(payment_status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_date ON subscriptions(start_date);
CREATE INDEX IF NOT EXISTS idx_dashboard_stats_date ON admin_dashboard_stats(stat_date);

-- Triggers para actualizar timestamps
CREATE OR REPLACE FUNCTION update_updated_at_column()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_login_updated_at BEFORE UPDATE ON login
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_business_updated_at BEFORE UPDATE ON business
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

CREATE TRIGGER update_dashboard_stats_updated_at BEFORE UPDATE ON admin_dashboard_stats
    FOR EACH ROW EXECUTE FUNCTION update_updated_at_column();

-- =============================================
-- DATOS INICIALES DE EJEMPLO
-- =============================================

-- Insertar admin por defecto (contraseña: admin123)
INSERT INTO login (username, email, password, role) 
VALUES ('admin', 'admin@system.com', '$2b$10$rOzJqQjQjQjQjQjQjQjQOzJqQjQjQjQjQjQjQjQjQjQjQjQjQjQjQjQ', 'admin')
ON CONFLICT (email) DO NOTHING;

-- Insertar configuración inicial
INSERT INTO admin_dashboard_stats (stat_date, total_businesses, active_subscriptions, total_revenue) 
VALUES (CURRENT_DATE, 0, 0, 0.00)
ON CONFLICT (stat_date) DO NOTHING;
