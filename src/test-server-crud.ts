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
            message: 'Inventario obtenido (TEST)',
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
            message: 'Item agregado (TEST)',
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
            message: 'Pagos obtenidos (TEST)',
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
            message: 'Pago creado (TEST)',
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
app.listen(PORT, () => {
    console.log(`🚀 Servidor de prueba corriendo en puerto ${PORT}`)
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
})

export default app
