import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// =============================================
// 📊 DASHBOARD Y ESTADÍSTICAS DEL ADMIN
// =============================================

export const getAdminDashboard = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Estadísticas generales
        const stats = await Promise.all([
            pool.query('SELECT COUNT(*) as total_users FROM login'),
            pool.query('SELECT COUNT(*) as total_businesses FROM business'),
            pool.query('SELECT COUNT(*) as total_services FROM services'),
            pool.query('SELECT COUNT(*) as total_reservations FROM reservations'),
            pool.query('SELECT COUNT(*) as total_reviews FROM reviews'),
            pool.query('SELECT COUNT(*) as pending_reservations FROM reservations WHERE status = $1', ['pending'])
        ])

        const dashboard = {
            totalUsers: parseInt(stats[0].rows[0].total_users),
            totalBusinesses: parseInt(stats[1].rows[0].total_businesses),
            totalServices: parseInt(stats[2].rows[0].total_services),
            totalReservations: parseInt(stats[3].rows[0].total_reservations),
            totalReviews: parseInt(stats[4].rows[0].total_reviews),
            pendingReservations: parseInt(stats[5].rows[0].pending_reservations)
        }

        res.status(200).json({
            message: 'Dashboard obtenido exitosamente',
            dashboard
        })

    } catch (error) {
        console.error('Error al obtener dashboard:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 🏢 GESTIÓN DE NEGOCIOS
// =============================================

export const getAllBusinesses = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10, search = '', status = 'all' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        let query = `
            SELECT 
                b.business_id,
                b.business_name,
                b.description,
                b.verified,
                b.created_at,
                l.username,
                l.email,
                l.role,
                COUNT(s.id) as total_services,
                COUNT(r.id) as total_reservations
            FROM business b
            JOIN login l ON b.user_id = l.id
            LEFT JOIN services s ON b.business_id = s.business_id
            LEFT JOIN reservations r ON s.id = r.service_id
        `

        let countQuery = 'SELECT COUNT(*) as total FROM business b JOIN login l ON b.user_id = l.id'

        const conditions = []
        const params = []

        if (search) {
            conditions.push(`(b.business_name ILIKE $${params.length + 1} OR l.username ILIKE $${params.length + 1})`)
            params.push(`%${search}%`)
        }

        if (status !== 'all') {
            conditions.push(`b.verified = $${params.length + 1}`)
            params.push(status === 'verified')
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ')
            countQuery += ' WHERE ' + conditions.join(' AND ')
        }

        query += ' GROUP BY b.business_id, b.business_name, b.description, b.verified, b.created_at, l.username, l.email, l.role'
        query += ` ORDER BY b.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
        params.push(Number(limit), offset)

        const [businesses, countResult] = await Promise.all([
            pool.query(query, params),
            pool.query(countQuery, params.slice(0, -2))
        ])

        const total = parseInt(countResult.rows[0].total)
        const totalPages = Math.ceil(total / Number(limit))

        res.status(200).json({
            message: 'Negocios obtenidos exitosamente',
            businesses: businesses.rows,
            pagination: {
                currentPage: Number(page),
                totalPages,
                total,
                limit: Number(limit)
            }
        })

    } catch (error) {
        console.error('Error al obtener negocios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const getBusinessById = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const business = await pool.query(`
            SELECT 
                b.*,
                l.username,
                l.email,
                l.created_at as user_created_at,
                COUNT(s.id) as total_services,
                COUNT(r.id) as total_reservations,
                AVG(rev.rating) as average_rating
            FROM business b
            JOIN login l ON b.user_id = l.id
            LEFT JOIN services s ON b.business_id = s.business_id
            LEFT JOIN reservations r ON s.id = r.service_id
            LEFT JOIN reviews rev ON s.id = rev.service_id
            WHERE b.business_id = $1
            GROUP BY b.business_id, l.username, l.email, l.created_at
        `, [business_id])

        if (business.rows.length === 0) {
            return res.status(404).json({ error: 'Negocio no encontrado' })
        }

        res.status(200).json({
            message: 'Negocio obtenido exitosamente',
            business: business.rows[0]
        })

    } catch (error) {
        console.error('Error al obtener negocio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const updateBusinessStatus = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const { verified, reason } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (typeof verified !== 'boolean') {
            return res.status(400).json({ error: 'El campo verified debe ser booleano' })
        }

        const business = await pool.query(
            'UPDATE business SET verified = $1 WHERE business_id = $2 RETURNING *',
            [verified, business_id]
        )

        if (business.rows.length === 0) {
            return res.status(404).json({ error: 'Negocio no encontrado' })
        }

        // Si hay razón, guardarla en un log o tabla de auditoría
        if (reason) {
            await pool.query(`
                INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
                VALUES ($1, $2, $3, $4, $5)
            `, [userId, verified ? 'verify_business' : 'unverify_business', 'business', business_id, reason])
        }

        res.status(200).json({
            message: `Negocio ${verified ? 'verificado' : 'desverificado'} exitosamente`,
            business: business.rows[0]
        })

    } catch (error) {
        console.error('Error al actualizar estado del negocio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const deleteBusiness = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const business = await pool.query(
            'DELETE FROM business WHERE business_id = $1 RETURNING *',
            [business_id]
        )

        if (business.rows.length === 0) {
            return res.status(404).json({ error: 'Negocio no encontrado' })
        }

        // Registrar acción de admin
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id)
            VALUES ($1, $2, $3, $4)
        `, [userId, 'delete_business', 'business', business_id])

        res.status(200).json({
            message: 'Negocio eliminado exitosamente',
            deletedBusiness: business.rows[0]
        })

    } catch (error) {
        console.error('Error al eliminar negocio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📦 INVENTARIO DEL ADMIN
// =============================================

export const getAdminInventory = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { category } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        let query = `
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
        `

        const params = []
        if (category) {
            query += ' WHERE category = $1'
            params.push(category)
        }

        query += ' ORDER BY created_at DESC'

        const inventory = await pool.query(query, params)

        res.status(200).json({
            message: 'Inventario obtenido exitosamente',
            inventory: inventory.rows,
            total: inventory.rows.length
        })

    } catch (error) {
        console.error('Error al obtener inventario:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const addInventoryItem = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { item_name, description, category, quantity, unit_price, min_stock } = req.body

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!item_name || !category || quantity === undefined || !unit_price) {
            return res.status(400).json({ error: 'item_name, category, quantity y unit_price son requeridos' })
        }

        const status = quantity <= (min_stock || 0) ? 'low_stock' : 'available'

        const result = await pool.query(`
            INSERT INTO admin_inventory (item_name, description, category, quantity, unit_price, min_stock, status)
            VALUES ($1, $2, $3, $4, $5, $6, $7)
            RETURNING *
        `, [item_name, description, category, quantity, unit_price, min_stock || 0, status])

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
        const { item_id } = req.params
        const { item_name, description, category, quantity, unit_price, min_stock } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const status = quantity <= (min_stock || 0) ? 'low_stock' : 'available'

        const result = await pool.query(`
            UPDATE admin_inventory 
            SET item_name = $1, description = $2, category = $3, quantity = $4, unit_price = $5, min_stock = $6, status = $7, updated_at = CURRENT_TIMESTAMP
            WHERE item_id = $8
            RETURNING *
        `, [item_name, description, category, quantity, unit_price, min_stock || 0, status, item_id])

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Item no encontrado' })
        }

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
        const { item_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const result = await pool.query(
            'DELETE FROM admin_inventory WHERE item_id = $1 RETURNING *',
            [item_id]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Item no encontrado' })
        }

        res.status(200).json({
            message: 'Item eliminado exitosamente',
            deletedItem: result.rows[0]
        })

    } catch (error) {
        console.error('Error al eliminar item:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 👥 GESTIÓN DE USUARIOS
// =============================================

export const getAllUsers = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10, role = 'all', search = '' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        let query = `
            SELECT 
                id, username, email, role, created_at,
                CASE 
                    WHEN role = 'business' THEN (
                        SELECT COUNT(*) FROM business WHERE user_id = login.id
                    )
                    ELSE 0
                END as business_count
            FROM login
        `

        let countQuery = 'SELECT COUNT(*) as total FROM login'

        const conditions = []
        const params = []

        if (role !== 'all') {
            conditions.push(`role = $${params.length + 1}`)
            params.push(role)
        }

        if (search) {
            conditions.push(`(username ILIKE $${params.length + 1} OR email ILIKE $${params.length + 1})`)
            params.push(`%${search}%`)
        }

        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ')
            countQuery += ' WHERE ' + conditions.join(' AND ')
        }

        query += ` ORDER BY created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
        params.push(Number(limit), offset)

        const [users, countResult] = await Promise.all([
            pool.query(query, params),
            pool.query(countQuery, params.slice(0, -2))
        ])

        const total = parseInt(countResult.rows[0].total)
        const totalPages = Math.ceil(total / Number(limit))

        res.status(200).json({
            message: 'Usuarios obtenidos exitosamente',
            users: users.rows,
            pagination: {
                currentPage: Number(page),
                totalPages,
                total,
                limit: Number(limit)
            }
        })

    } catch (error) {
        console.error('Error al obtener usuarios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

export const deleteUser = async (req: AuthRequest, res: Response) => {
    try {
        const { user_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (userId === user_id) {
            return res.status(400).json({ error: 'No puedes eliminar tu propia cuenta' })
        }

        const user = await pool.query(
            'DELETE FROM login WHERE id = $1 RETURNING username, email, role',
            [user_id]
        )

        if (user.rows.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' })
        }

        // Registrar acción de admin
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id)
            VALUES ($1, $2, $3, $4)
        `, [userId, 'delete_user', 'user', user_id])

        res.status(200).json({
            message: 'Usuario eliminado exitosamente',
            deletedUser: user.rows[0]
        })

    } catch (error) {
        console.error('Error al eliminar usuario:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
