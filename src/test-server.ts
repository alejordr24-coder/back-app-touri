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

// Admin CRUD endpoints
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
    console.log(`🚀 Servidor corriendo en puerto ${PORT}`)
    console.log(`📊 CRUD Admin disponible en http://localhost:${PORT}/admin/`)
    console.log(`🔧 Endpoints de prueba:`)
    console.log(`  - GET /admin/profile`)
    console.log(`  - GET /admin/inventory-crud`)
    console.log(`  - POST /admin/inventory-crud`)
    console.log(`  - GET /admin/app-payments`)
    console.log(`  - POST /admin/app-payments`)
})

export default app
