import express from 'express'
import { ping, business } from './controlers/pingControler.js'
import { register, login, verifyToken, getProfile } from './controlers/authControler.js'
import { requireBusiness, requireClient } from './middleware/roleMiddleware.js'
import { requireAdmin } from './middleware/adminMiddleware.js'
import { 
    getAdminProfile,
    getAdminInventory as getInventory,
    addInventoryItem as addInventory,
    updateInventoryItem as updateInventory,
    deleteInventoryItem as deleteInventory,
    getAppPayments,
    createAppPayment,
    updatePaymentStatus,
    getSystemSettings,
    updateSystemSetting,
    getAdminActions
} from './controlers/adminCrudControler.js'
import pool from './dataBase/db.js'

const app = express()
const PORT = process.env.PORT || 3000

// Middleware
app.use(express.json())

// Función para crear tablas si no existen
async function createTables() {
    try {
        console.log('🔧 Creando tablas para CRUD Admin...')
        
        // Tabla admin_inventory
        await pool.query(`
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
            )
        `)

        // Tabla app_payments
        await pool.query(`
            CREATE TABLE IF NOT EXISTS app_payments (
                id SERIAL PRIMARY KEY,
                payment_type VARCHAR(50) NOT NULL,
                amount DECIMAL(10,2) NOT NULL,
                payment_method VARCHAR(50) NOT NULL,
                payment_status VARCHAR(20) DEFAULT 'pending' CHECK (payment_status IN ('pending', 'completed', 'failed', 'refunded')),
                description TEXT,
                transaction_id VARCHAR(255),
                billing_period VARCHAR(20) DEFAULT 'monthly',
                next_billing_date DATE,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `)

        // Tabla system_settings
        await pool.query(`
            CREATE TABLE IF NOT EXISTS system_settings (
                id SERIAL PRIMARY KEY,
                setting_key VARCHAR(100) UNIQUE NOT NULL,
                setting_value TEXT,
                description TEXT,
                updated_by INTEGER,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `)

        // Tabla admin_actions
        await pool.query(`
            CREATE TABLE IF NOT EXISTS admin_actions (
                id SERIAL PRIMARY KEY,
                admin_id INTEGER,
                action VARCHAR(50) NOT NULL,
                entity_type VARCHAR(50) NOT NULL,
                entity_id INTEGER NOT NULL,
                reason TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            )
        `)

        // Insertar datos de prueba
        await pool.query(`
            INSERT INTO admin_inventory (item_name, description, category, quantity, unit_price, min_stock) 
            VALUES 
                ('Licencia Premium', 'Licencia anual para 100 negocios', 'software', 50, 299.99, 10),
                ('Soporte Técnico', 'Soporte 24/7 por mes', 'servicio', 100, 99.99, 20),
                ('Almacenamiento Cloud', '100GB de almacenamiento', 'infraestructura', 200, 49.99, 50)
            ON CONFLICT DO NOTHING
        `)

        await pool.query(`
            INSERT INTO app_payments (payment_type, amount, payment_method, description) 
            VALUES 
                ('app_subscription', 299.99, 'credit_card', 'Suscripción mensual plan Profesional'),
                ('api_usage', 49.99, 'paypal', 'Cargo por uso de API'),
                ('premium_features', 199.99, 'bank_transfer', 'Actualización a plan Enterprise')
            ON CONFLICT DO NOTHING
        `)

        console.log('✅ Tablas creadas y datos de prueba insertados')
        
    } catch (error) {
        console.error('❌ Error al crear tablas:', error)
    }
}

// Routes básicas
app.post('/ping', ping)
app.post('/auth/register', register)
app.post('/auth/login', login)
app.get('/auth/profile', verifyToken, getProfile)

// Endpoints de prueba SIN autenticación para demostrar CRUD
app.get('/test/inventory', async (req, res) => {
    try {
        const inventory = await pool.query(`
            SELECT 
                item_id,
                item_name,
                description,
                category,
                quantity,
                unit_price,
                min_stock,
                status,
                created_at,
                updated_at
            FROM admin_inventory 
            ORDER BY created_at DESC
        `)
        res.status(200).json({
            message: '📦 Inventario obtenido (TEST)',
            inventory: inventory.rows,
            total_items: inventory.rows.length
        })
    } catch (error) {
        console.error('Error:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
})

app.post('/test/inventory', async (req, res) => {
    try {
        const { item_name, description, category, quantity, unit_price, min_stock = 5 } = req.body
        
        if (!item_name || !category || quantity === undefined || !unit_price) {
            return res.status(400).json({ error: 'item_name, category, quantity y unit_price son requeridos' })
        }

        let status = 'available'
        if (quantity === 0) {
            status = 'out_of_stock'
        } else if (quantity <= min_stock) {
            status = 'low_stock'
        }

        const result = await pool.query(`
            INSERT INTO admin_inventory (
                item_name, description, category, quantity, unit_price, min_stock, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `, [item_name, description, category, quantity, unit_price, min_stock, status])

        res.status(201).json({
            message: '✅ Item agregado (TEST)',
            item: result.rows[0]
        })
    } catch (error) {
        console.error('Error:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
})

app.get('/test/payments', async (req, res) => {
    try {
        const payments = await pool.query(`
            SELECT 
                id,
                payment_type,
                amount,
                payment_method,
                payment_status,
                description,
                transaction_id,
                created_at,
                updated_at
            FROM app_payments 
            ORDER BY created_at DESC
        `)

        const stats = await pool.query(`
            SELECT 
                COUNT(*) as total_payments,
                COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_payments,
                COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_payments,
                COUNT(CASE WHEN payment_status = 'failed' THEN 1 END) as failed_payments,
                COALESCE(SUM(CASE WHEN payment_status = 'completed' THEN amount END), 0) as total_revenue
            FROM app_payments
        `)

        res.status(200).json({
            message: '💰 Pagos obtenidos (TEST)',
            payments: payments.rows,
            stats: stats.rows[0]
        })
    } catch (error) {
        console.error('Error:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
})

app.post('/test/payments', async (req, res) => {
    try {
        const { payment_type, amount, payment_method, description } = req.body

        if (!payment_type || !amount || !payment_method) {
            return res.status(400).json({ error: 'payment_type, amount y payment_method son requeridos' })
        }

        const result = await pool.query(`
            INSERT INTO app_payments (
                payment_type, amount, payment_method, payment_status, description
            ) VALUES ($1, $2, $3, 'pending', $4)
            RETURNING *
        `, [payment_type, amount, payment_method, description])

        res.status(201).json({
            message: '✅ Pago creado (TEST)',
            payment: result.rows[0]
        })
    } catch (error) {
        console.error('Error:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
})

// Admin CRUD endpoints (con autenticación)
app.get('/admin/profile', requireAdmin, getAdminProfile)
app.get('/admin/inventory-crud', requireAdmin, getInventory)
app.post('/admin/inventory-crud', requireAdmin, addInventory)
app.put('/admin/inventory-crud/:item_id', requireAdmin, updateInventory)
app.delete('/admin/inventory-crud/:item_id', requireAdmin, deleteInventory)
app.get('/admin/app-payments', requireAdmin, getAppPayments)
app.post('/admin/app-payments', requireAdmin, createAppPayment)
app.put('/admin/app-payments/:payment_id/status', requireAdmin, updatePaymentStatus)
app.get('/admin/settings', requireAdmin, getSystemSettings)
app.put('/admin/settings', requireAdmin, updateSystemSetting)
app.get('/admin/actions', requireAdmin, getAdminActions)

// Iniciar servidor
app.listen(PORT, async () => {
    console.log(`🚀 Servidor de prueba corriendo en puerto ${PORT}`)
    
    // Crear tablas al iniciar
    await createTables()
    
    console.log(`📊 CRUD Admin disponible para pruebas:`)
    console.log(`  🔥 TEST endpoints (SIN auth):`)
    console.log(`     - GET  /test/inventory - Ver inventario`)
    console.log(`     - POST /test/inventory - Agregar item`)
    console.log(`     - GET  /test/payments - Ver pagos`)
    console.log(`     - POST /test/payments - Crear pago`)
    console.log(`  🔐 Admin endpoints (CON auth):`)
    console.log(`     - GET /admin/inventory-crud`)
    console.log(`     - POST /admin/inventory-crud`)
    console.log(`     - GET /admin/app-payments`)
    console.log(`     - POST /admin/app-payments`)
    console.log(`\n🎯 Ejemplos de prueba:`)
    console.log(`curl http://localhost:3000/test/inventory`)
    console.log(`curl -X POST http://localhost:3000/test/inventory -H "Content-Type: application/json" -d '{"item_name":"Test","category":"test","quantity":10,"unit_price":99.99}'`)
})

export default app
