import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import bcrypt from 'bcryptjs'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// =============================================
// 👤 PERFIL DEL ADMINISTRADOR
// =============================================

export const getAdminProfile = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const admin = await pool.query(`
            SELECT id, username, email, role, created_at
            FROM login 
            WHERE id = $1 AND role = 'admin'
        `, [userId])

        if (admin.rows.length === 0) {
            return res.status(404).json({ error: 'Administrador no encontrado' })
        }

        res.status(200).json({
            message: 'Perfil de administrador obtenido',
            admin: admin.rows[0]
        })

    } catch (error) {
        console.error('Error al obtener perfil de admin:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📦 CRUD DE INVENTARIO ADMIN
// =============================================

export const getAdminInventory = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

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
                updated_at,
                CASE 
                    WHEN quantity <= min_stock THEN 'low_stock'
                    WHEN quantity = 0 THEN 'out_of_stock'
                    ELSE 'available'
                END as current_status
            FROM admin_inventory 
            ORDER BY created_at DESC
        `)

        res.status(200).json({
            message: 'Inventario obtenido exitosamente',
            inventory: inventory.rows,
            total_items: inventory.rows.length
        })

    } catch (error) {
        console.error('Error al obtener inventario:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const addInventoryItem = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { item_name, description, category, quantity, unit_price, min_stock = 5 } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!item_name || !category || quantity === undefined || !unit_price) {
            return res.status(400).json({ error: 'item_name, category, quantity y unit_price son requeridos' })
        }

        // Determinar estado basado en stock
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

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'create_inventory', 'inventory', $2, $3)
        `, [userId, result.rows[0].item_id, `Creó item: ${item_name}`])

        res.status(201).json({
            message: 'Item agregado al inventario exitosamente',
            item: result.rows[0]
        })

    } catch (error) {
        console.error('Error al agregar item al inventario:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const updateInventoryItem = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { item_id } = req.params
        const { item_name, description, category, quantity, unit_price, min_stock } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el item existe
        const existingItem = await pool.query(`
            SELECT * FROM admin_inventory WHERE item_id = $1
        `, [item_id])

        if (existingItem.rows.length === 0) {
            return res.status(404).json({ error: 'Item no encontrado' })
        }

        // Determinar estado basado en stock
        const finalQuantity = quantity !== undefined ? quantity : existingItem.rows[0].quantity
        const finalMinStock = min_stock !== undefined ? min_stock : existingItem.rows[0].min_stock
        
        let status = 'available'
        if (finalQuantity === 0) {
            status = 'out_of_stock'
        } else if (finalQuantity <= finalMinStock) {
            status = 'low_stock'
        }

        const result = await pool.query(`
            UPDATE admin_inventory 
            SET 
                item_name = COALESCE($1, item_name),
                description = COALESCE($2, description),
                category = COALESCE($3, category),
                quantity = COALESCE($4, quantity),
                unit_price = COALESCE($5, unit_price),
                min_stock = COALESCE($6, min_stock),
                status = $7,
                updated_at = CURRENT_TIMESTAMP
            WHERE item_id = $8
            RETURNING *
        `, [item_name, description, category, quantity, unit_price, min_stock, status, item_id])

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'update_inventory', 'inventory', $2, $3)
        `, [userId, item_id, `Actualizó item: ${item_name || existingItem.rows[0].item_name}`])

        res.status(200).json({
            message: 'Item actualizado exitosamente',
            item: result.rows[0]
        })

    } catch (error) {
        console.error('Error al actualizar item:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const deleteInventoryItem = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { item_id } = req.params

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el item existe
        const existingItem = await pool.query(`
            SELECT item_name FROM admin_inventory WHERE item_id = $1
        `, [item_id])

        if (existingItem.rows.length === 0) {
            return res.status(404).json({ error: 'Item no encontrado' })
        }

        await pool.query(`
            DELETE FROM admin_inventory WHERE item_id = $1
        `, [item_id])

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'delete_inventory', 'inventory', $2, $3)
        `, [userId, item_id, `Eliminó item: ${existingItem.rows[0].item_name}`])

        res.status(200).json({
            message: 'Item eliminado exitosamente'
        })

    } catch (error) {
        console.error('Error al eliminar item:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💳 CONTROL DE PAGOS DE LA APP
// =============================================

export const getAppPayments = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { status, period = 'month' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        let dateFilter = ''
        switch (period) {
            case 'week':
                dateFilter = "AND created_at >= CURRENT_DATE - INTERVAL '1 week'"
                break
            case 'month':
                dateFilter = "AND created_at >= CURRENT_DATE - INTERVAL '1 month'"
                break
            case 'year':
                dateFilter = "AND created_at >= CURRENT_DATE - INTERVAL '1 year'"
                break
        }

        let statusFilter = ''
        if (status) {
            statusFilter = `AND payment_status = '${status}'`
        }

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
            WHERE 1=1 ${dateFilter} ${statusFilter}
            ORDER BY created_at DESC
        `)

        // Estadísticas
        const stats = await pool.query(`
            SELECT 
                COUNT(*) as total_payments,
                COUNT(CASE WHEN payment_status = 'completed' THEN 1 END) as completed_payments,
                COUNT(CASE WHEN payment_status = 'pending' THEN 1 END) as pending_payments,
                COUNT(CASE WHEN payment_status = 'failed' THEN 1 END) as failed_payments,
                COALESCE(SUM(CASE WHEN payment_status = 'completed' THEN amount END), 0) as total_revenue,
                COALESCE(SUM(CASE WHEN payment_status = 'completed' AND created_at >= CURRENT_DATE THEN amount END), 0) as today_revenue
            FROM app_payments 
            WHERE 1=1 ${dateFilter}
        `)

        res.status(200).json({
            message: 'Pagos de la app obtenidos',
            payments: payments.rows,
            stats: stats.rows[0],
            period
        })

    } catch (error) {
        console.error('Error al obtener pagos de la app:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const createAppPayment = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { payment_type, amount, payment_method, description } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!payment_type || !amount || !payment_method) {
            return res.status(400).json({ error: 'payment_type, amount y payment_method son requeridos' })
        }

        const result = await pool.query(`
            INSERT INTO app_payments (
                payment_type, amount, payment_method, payment_status, description
            ) VALUES ($1, $2, $3, 'pending', $4)
            RETURNING *
        `, [payment_type, amount, payment_method, description])

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'create_payment', 'app_payment', $2, $3)
        `, [userId, result.rows[0].id, `Creó pago: ${payment_type} - $${amount}`])

        res.status(201).json({
            message: 'Pago de la app creado exitosamente',
            payment: result.rows[0]
        })

    } catch (error) {
        console.error('Error al crear pago de la app:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const updatePaymentStatus = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { payment_id } = req.params
        const { payment_status, transaction_id } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!payment_status) {
            return res.status(400).json({ error: 'payment_status es requerido' })
        }

        // Verificar que el pago existe
        const existingPayment = await pool.query(`
            SELECT * FROM app_payments WHERE id = $1
        `, [payment_id])

        if (existingPayment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado' })
        }

        const result = await pool.query(`
            UPDATE app_payments 
            SET 
                payment_status = $1,
                transaction_id = COALESCE($2, transaction_id),
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $3
            RETURNING *
        `, [payment_status, transaction_id, payment_id])

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'update_payment', 'app_payment', $2, $3)
        `, [userId, payment_id, `Actualizó estado de pago a: ${payment_status}`])

        res.status(200).json({
            message: 'Estado del pago actualizado exitosamente',
            payment: result.rows[0]
        })

    } catch (error) {
        console.error('Error al actualizar estado del pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 CONFIGURACIÓN DEL SISTEMA
// =============================================

export const getSystemSettings = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const settings = await pool.query(`
            SELECT setting_key, setting_value, description, updated_at
            FROM system_settings
            ORDER BY setting_key
        `)

        res.status(200).json({
            message: 'Configuración del sistema obtenida',
            settings: settings.rows
        })

    } catch (error) {
        console.error('Error al obtener configuración:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const updateSystemSetting = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { setting_key, setting_value, description } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!setting_key || setting_value === undefined) {
            return res.status(400).json({ error: 'setting_key y setting_value son requeridos' })
        }

        const result = await pool.query(`
            INSERT INTO system_settings (setting_key, setting_value, description, updated_by)
            VALUES ($1, $2, $3, $4)
            ON CONFLICT (setting_key) 
            DO UPDATE SET
                setting_value = EXCLUDED.setting_value,
                description = COALESCE(EXCLUDED.description, system_settings.description),
                updated_by = EXCLUDED.updated_by,
                updated_at = CURRENT_TIMESTAMP
            RETURNING *
        `, [setting_key, setting_value, description, userId])

        // Registrar acción
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, 'update_setting', 'system_setting', $2, $3)
        `, [userId, setting_key, `Actualizó configuración: ${setting_key}`])

        res.status(200).json({
            message: 'Configuración actualizada exitosamente',
            setting: result.rows[0]
        })

    } catch (error) {
        console.error('Error al actualizar configuración:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 HISTORIAL DE ACCIONES DEL ADMIN
// =============================================

export const getAdminActions = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { limit = 50, action_type } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        let actionFilter = ''
        if (action_type) {
            actionFilter = `AND aa.action = '${action_type}'`
        }

        const actions = await pool.query(`
            SELECT 
                aa.id,
                aa.action,
                aa.entity_type,
                aa.entity_id,
                aa.reason,
                aa.created_at,
                l.username as admin_username
            FROM admin_actions aa
            JOIN login l ON aa.admin_id = l.id
            WHERE 1=1 ${actionFilter}
            ORDER BY aa.created_at DESC
            LIMIT $1
        `, [limit])

        res.status(200).json({
            message: 'Historial de acciones obtenido',
            actions: actions.rows,
            total_count: actions.rows.length
        })

    } catch (error) {
        console.error('Error al obtener historial de acciones:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
