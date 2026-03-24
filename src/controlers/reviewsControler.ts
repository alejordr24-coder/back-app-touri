import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// ✅ CREAR RESEÑA (solo clientes)
export const createReview = async (req: AuthRequest, res: Response) => {
    try {
        const { service_id, rating, comment } = req.body
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!service_id || !rating) {
            return res.status(400).json({ error: 'ID del servicio y calificación son requeridos' })
        }

        if (rating < 1 || rating > 5) {
            return res.status(400).json({ error: 'La calificación debe estar entre 1 y 5' })
        }

        // Verificar que el servicio existe
        const serviceCheck = await pool.query('SELECT * FROM services WHERE id = $1', [service_id])
        if (serviceCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Servicio no encontrado' })
        }

        // Verificar que el cliente no haya reseñado antes este servicio
        const existingReview = await pool.query(
            'SELECT * FROM reviews WHERE service_id = $1 AND client_id = $2',
            [service_id, clientId]
        )

        if (existingReview.rows.length > 0) {
            return res.status(400).json({ error: 'Ya has reseñado este servicio' })
        }

        const result = await pool.query(
            'INSERT INTO reviews (service_id, client_id, rating, comment) VALUES($1, $2, $3, $4) RETURNING *',
            [service_id, clientId, rating, comment]
        )

        res.status(201).json({
            message: 'Reseña creada exitosamente',
            review: result.rows[0]
        })
    } catch (error) {
        console.error('Error al crear reseña:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER RESEÑAS DE UN SERVICIO
export const getServiceReviews = async (req: Request, res: Response) => {
    try {
        const { service_id } = req.params

        const result = await pool.query(`
            SELECT r.*, l.username as client_name 
            FROM reviews r 
            JOIN login l ON r.client_id = l.id 
            WHERE r.service_id = $1 
            ORDER BY r.created_at DESC
        `, [service_id])

        // Calcular promedio de calificaciones
        const avgResult = await pool.query(
            'SELECT AVG(rating) as average_rating FROM reviews WHERE service_id = $1',
            [service_id]
        )

        res.json({
            message: 'Reseñas obtenidas exitosamente',
            reviews: result.rows,
            average_rating: parseFloat(avgResult.rows[0]?.average_rating || 0).toFixed(1)
        })
    } catch (error) {
        console.error('Error al obtener reseñas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER MIS RESEÑAS (solo clientes)
export const getMyReviews = async (req: AuthRequest, res: Response) => {
    try {
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const result = await pool.query(`
            SELECT r.*, s.title as service_title, l.username as business_name
            FROM reviews r 
            JOIN services s ON r.service_id = s.id
            JOIN login l ON s.business_id = l.id
            WHERE r.client_id = $1 
            ORDER BY r.created_at DESC
        `, [clientId])

        res.json({
            message: 'Mis reseñas obtenidas exitosamente',
            reviews: result.rows
        })
    } catch (error) {
        console.error('Error al obtener mis reseñas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ EDITAR RESEÑA (solo clientes - solo sus reseñas)
export const updateReview = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params
        const { rating, comment } = req.body
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (rating && (rating < 1 || rating > 5)) {
            return res.status(400).json({ error: 'La calificación debe estar entre 1 y 5' })
        }

        // Verificar que la reseña pertenezca a este cliente
        const reviewCheck = await pool.query(
            'SELECT * FROM reviews WHERE id = $1 AND client_id = $2',
            [id, clientId]
        )

        if (reviewCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Reseña no encontrada o no pertenece a tu usuario' })
        }

        const result = await pool.query(
            'UPDATE reviews SET rating = $1, comment = $2 WHERE id = $3 RETURNING *',
            [rating, comment, id]
        )

        res.json({
            message: 'Reseña actualizada exitosamente',
            review: result.rows[0]
        })
    } catch (error) {
        console.error('Error al actualizar reseña:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ ELIMINAR RESEÑA (solo clientes - solo sus reseñas)
export const deleteReview = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que la reseña pertenezca a este cliente
        const reviewCheck = await pool.query(
            'SELECT * FROM reviews WHERE id = $1 AND client_id = $2',
            [id, clientId]
        )

        if (reviewCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Reseña no encontrada o no pertenece a tu usuario' })
        }

        await pool.query('DELETE FROM reviews WHERE id = $1', [id])

        res.json({
            message: 'Reseña eliminada exitosamente'
        })
    } catch (error) {
        console.error('Error al eliminar reseña:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
