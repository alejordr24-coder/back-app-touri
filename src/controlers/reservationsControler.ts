import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import { validate, validateParams, reservationSchema } from '../middleware/validationMiddleware.js'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// ✅ CREAR RESERVA (solo clientes)
export const createReservation = async (req: AuthRequest, res: Response) => {
    try {
        const { service_id, reservation_date } = req.body
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Validación con JOI
        const { error } = reservationSchema.validate(req.body)
        if (error) {
            return res.status(400).json({
                error: 'Datos inválidos',
                details: error.details.map((d: any) => ({
                    campo: d.path.join('.'),
                    mensaje: d.message
                }))
            })
        }

        // Verificar que el servicio existe
        const serviceCheck = await pool.query('SELECT * FROM services WHERE id = $1', [service_id])
        if (serviceCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Servicio no encontrado' })
        }

        // Verificar que no haya reserva ya para este cliente y servicio
        const existingReservation = await pool.query(
            'SELECT * FROM reservations WHERE service_id = $1 AND client_id = $2 AND status != $3',
            [service_id, clientId, 'cancelled']
        )

        if (existingReservation.rows.length > 0) {
            return res.status(400).json({ error: 'Ya tienes una reserva para este servicio' })
        }

        const result = await pool.query(
            'INSERT INTO reservations (service_id, client_id, reservation_date) VALUES($1, $2, $3) RETURNING *',
            [service_id, clientId, reservation_date]
        )

        res.status(201).json({
            message: 'Reserva creada exitosamente',
            reservation: result.rows[0]
        })
    } catch (error) {
        console.error('Error al crear reserva:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER MIS RESERVAS (solo clientes)
export const getMyReservations = async (req: AuthRequest, res: Response) => {
    try {
        const clientId = req.user?.userId

        if (!clientId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const result = await pool.query(`
            SELECT r.*, s.title as service_title, l.username as business_name, l.phone
            FROM reservations r 
            JOIN services s ON r.service_id = s.id
            JOIN login l ON s.business_id = l.id
            WHERE r.client_id = $1 
            ORDER BY r.reservation_date DESC
        `, [clientId])

        res.json({
            message: 'Mis reservas obtenidas exitosamente',
            reservations: result.rows
        })
    } catch (error) {
        console.error('Error al obtener mis reservas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER RESERVAS DE MIS SERVICIOS (solo empresas)
export const getServiceReservations = async (req: AuthRequest, res: Response) => {
    try {
        const businessId = req.user?.userId

        if (!businessId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const result = await pool.query(`
            SELECT r.*, s.title as service_title, l.username as client_name
            FROM reservations r 
            JOIN services s ON r.service_id = s.id
            JOIN login l ON r.client_id = l.id
            WHERE s.business_id = $1 
            ORDER BY r.reservation_date DESC
        `, [businessId])

        res.json({
            message: 'Reservas de mis servicios obtenidas exitosamente',
            reservations: result.rows
        })
    } catch (error) {
        console.error('Error al obtener reservas de servicios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ ACTUALIZAR ESTADO DE RESERVA (empresas y clientes)
export const updateReservationStatus = async (req: AuthRequest, res: Response) => {
    try {
        const { id } = req.params
        const { status } = req.body
        const userId = req.user?.userId
        const userRole = req.user?.role

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!['pending', 'confirmed', 'cancelled', 'completed'].includes(status)) {
            return res.status(400).json({ error: 'Estado inválido' })
        }

        // Verificar que la reserva exista y obtener detalles
        const reservationCheck = await pool.query(`
            SELECT r.*, s.business_id, r.client_id
            FROM reservations r 
            JOIN services s ON r.service_id = s.id 
            WHERE r.id = $1
        `, [id])

        if (reservationCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Reserva no encontrada' })
        }

        const reservation = reservationCheck.rows[0]

        // Verificar permisos: solo el cliente o la empresa pueden modificar
        if (userRole === 'cliente' && reservation.client_id !== userId) {
            return res.status(403).json({ error: 'No puedes modificar esta reserva' })
        }

        if (userRole === 'business' && reservation.business_id !== userId) {
            return res.status(403).json({ error: 'No puedes modificar esta reserva' })
        }

        // Reglas de estado según rol
        if (userRole === 'cliente' && !['cancelled'].includes(status)) {
            return res.status(403).json({ error: 'Los clientes solo pueden cancelar reservas' })
        }

        if (userRole === 'business' && !['confirmed', 'completed'].includes(status)) {
            return res.status(403).json({ error: 'Las empresas solo pueden confirmar o completar reservas' })
        }

        const result = await pool.query(
            'UPDATE reservations SET status = $1 WHERE id = $2 RETURNING *',
            [status, id]
        )

        res.json({
            message: 'Estado de reserva actualizado exitosamente',
            reservation: result.rows[0]
        })
    } catch (error) {
        console.error('Error al actualizar estado de reserva:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
