-- =============================================
-- TABLAS PARA SISTEMA DE ADMINISTRACIÓN
-- =============================================

-- 1. TABLA DE INVENTARIO DEL ADMIN
CREATE TABLE IF NOT EXISTS admin_inventory (
    item_id SERIAL PRIMARY KEY,
    item_name VARCHAR(100) NOT NULL,
    description TEXT,
    category VARCHAR(50) NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 0,
    unit_price DECIMAL(10,2) NOT NULL,
    min_stock INTEGER DEFAULT 5,
    status VARCHAR(20) DEFAULT 'available' CHECK (status IN ('available', 'low_stock', 'out_of_stock')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 2. TABLA DE ACCIONES DE ADMIN (AUDITORÍA)
CREATE TABLE IF NOT EXISTS admin_actions (
    id SERIAL PRIMARY KEY,
    admin_id INTEGER REFERENCES login(id) ON DELETE SET NULL,
    action VARCHAR(50) NOT NULL, -- 'verify_business', 'delete_user', 'update_inventory', etc.
    entity_type VARCHAR(50) NOT NULL, -- 'business', 'user', 'inventory', etc.
    entity_id INTEGER NOT NULL,
    reason TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- 3. TABLA DE CONFIGURACIÓN DEL SISTEMA
CREATE TABLE IF NOT EXISTS system_settings (
    id SERIAL PRIMARY KEY,
    setting_key VARCHAR(100) UNIQUE NOT NULL,
    setting_value TEXT,
    description TEXT,
    updated_by INTEGER REFERENCES login(id) ON DELETE SET NULL,
    updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Índices para mejor rendimiento
CREATE INDEX IF NOT EXISTS idx_admin_inventory_category ON admin_inventory(category);
CREATE INDEX IF NOT EXISTS idx_admin_inventory_status ON admin_inventory(status);
CREATE INDEX IF NOT EXISTS idx_admin_actions_admin_id ON admin_actions(admin_id);
CREATE INDEX IF NOT EXISTS idx_admin_actions_entity ON admin_actions(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_system_settings_key ON system_settings(setting_key);

-- Trigger para actualizar updated_at en admin_inventory
CREATE OR REPLACE FUNCTION update_admin_inventory_updated_at()
RETURNS TRIGGER AS $$
BEGIN
    NEW.updated_at = CURRENT_TIMESTAMP;
    RETURN NEW;
END;
$$ language 'plpgsql';

CREATE TRIGGER update_admin_inventory_updated_at 
BEFORE UPDATE ON admin_inventory 
FOR EACH ROW EXECUTE FUNCTION update_admin_inventory_updated_at();

-- Datos iniciales para configuración del sistema
INSERT INTO system_settings (setting_key, setting_value, description) VALUES
('site_name', 'LoginApp', 'Nombre del sitio'),
('max_business_per_user', '3', 'Máximo de negocios por usuario'),
('require_business_verification', 'true', 'Requerir verificación de negocios'),
('maintenance_mode', 'false', 'Modo de mantenimiento')
ON CONFLICT (setting_key) DO NOTHING;

-- Datos iniciales para inventario de ejemplo
INSERT INTO admin_inventory (item_name, description, category, quantity, unit_price, min_stock) VALUES
('Licencia Premium', 'Licencia mensual para negocios premium', 'licencias', 100, 29.99, 10),
('Soporte Técnico', 'Horas de soporte técnico', 'servicios', 50, 15.00, 5),
('Marketing Digital', 'Paquete de marketing básico', 'marketing', 25, 99.99, 3),
('Hosting Anual', 'Hosting para sitios web', 'hosting', 30, 120.00, 8)
ON CONFLICT DO NOTHING;

-- Comentarios para las tablas
COMMENT ON TABLE admin_inventory IS 'Inventario de productos/servicios del administrador';
COMMENT ON TABLE admin_actions IS 'Registro de acciones realizadas por administradores (auditoría)';
COMMENT ON TABLE system_settings IS 'Configuración general del sistema';
