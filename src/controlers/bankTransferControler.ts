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
// 🏦 INICIAR PAGO POR TRANSFERENCIA BANCARIA
// =============================================

export const createBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { reservation_id, amount, bank_name, account_number, account_holder, reference_number, payment_date } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!reservation_id || !amount || !bank_name || !account_number || !reference_number) {
            return res.status(400).json({ 
                error: 'reservation_id, amount, bank_name, account_number y reference_number son requeridos' 
            })
        }

        // Verificar que la reserva exista y pertenezca al usuario
        const reservation = await pool.query(`
            SELECT r.*, s.title as service_title, s.business_id
            FROM reservations r
            JOIN services s ON r.service_id = s.id
            WHERE r.id = $1 AND r.client_id = $2 AND r.status = 'pending'
        `, [reservation_id, userId])

        if (reservation.rows.length === 0) {
            return res.status(404).json({ error: 'Reserva no encontrada o no está pendiente' })
        }

        // Guardar información del pago por transferencia
        const payment = await pool.query(`
            INSERT INTO payments (
                reservation_id, 
                amount, 
                currency, 
                status, 
                payment_method, 
                bank_name, 
                account_number, 
                account_holder, 
                reference_number, 
                payment_date
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10)
            RETURNING *
        `, [
            reservation_id, 
            amount, 
            'VES', // Bolívares para Venezuela
            'pending_confirmation', 
            'bank_transfer', 
            bank_name, 
            account_number, 
            account_holder || null, 
            reference_number, 
            payment_date || new Date()
        ])

        res.status(201).json({
            message: 'Solicitud de pago por transferencia registrada exitosamente',
            payment: payment.rows[0],
            next_steps: [
                'El administrador revisará tu pago',
                'Recibirás una notificación cuando sea confirmado',
                'Tu reserva será activada tras la confirmación'
            ]
        })

    } catch (error) {
        console.error('Error al crear pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ CONFIRMAR PAGO (ADMIN)
// =============================================

export const confirmBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { notes } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el pago exista y esté pendiente
        const payment = await pool.query(`
            SELECT p.*, r.client_id
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            WHERE p.id = $1 AND p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no está pendiente de confirmación' })
        }

        // Actualizar el pago como confirmado
        const updatedPayment = await pool.query(`
            UPDATE payments 
            SET status = 'succeeded', 
                confirmed_by = $1, 
                confirmed_at = CURRENT_TIMESTAMP,
                admin_notes = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $3
            RETURNING *
        `, [userId, notes || null, payment_id])

        // Actualizar el estado de la reserva
        await pool.query(`
            UPDATE reservations 
            SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
        `, [payment.rows[0].reservation_id])

        // Registrar acción del admin
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, $2, $3, $4, $5)
        `, [userId, 'confirm_bank_transfer', 'payment', payment_id, notes || 'Pago confirmado'])

        res.status(200).json({
            message: 'Pago confirmado exitosamente',
            payment: updatedPayment.rows[0]
        })

    } catch (error) {
        console.error('Error al confirmar pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ❌ RECHAZAR PAGO (ADMIN)
// =============================================

export const rejectBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { rejection_reason } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!rejection_reason) {
            return res.status(400).json({ error: 'rejection_reason es requerido' })
        }

        // Verificar que el pago exista y esté pendiente
        const payment = await pool.query(`
            SELECT p.*, r.client_id
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            WHERE p.id = $1 AND p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no está pendiente de confirmación' })
        }

        // Actualizar el pago como rechazado
        const updatedPayment = await pool.query(`
            UPDATE payments 
            SET status = 'failed', 
                rejected_by = $1, 
                rejected_at = CURRENT_TIMESTAMP,
                rejection_reason = $2,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $3
            RETURNING *
        `, [userId, rejection_reason, payment_id])

        // Cancelar la reserva
        await pool.query(`
            UPDATE reservations 
            SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
        `, [payment.rows[0].reservation_id])

        // Registrar acción del admin
        await pool.query(`
            INSERT INTO admin_actions (admin_id, action, entity_type, entity_id, reason)
            VALUES ($1, $2, $3, $4, $5)
        `, [userId, 'reject_bank_transfer', 'payment', payment_id, rejection_reason])

        res.status(200).json({
            message: 'Pago rechazado exitosamente',
            payment: updatedPayment.rows[0]
        })

    } catch (error) {
        console.error('Error al rechazar pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 OBTENER PAGOS PENDIENTES (ADMIN)
// =============================================

export const getPendingBankTransfers = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10 } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        const payments = await pool.query(`
            SELECT 
                p.*,
                r.client_id,
                l.username as client_username,
                l.email as client_email,
                s.title as service_title,
                b.business_name
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN login l ON r.client_id = l.id
            JOIN services s ON r.service_id = s.id
            JOIN business b ON s.business_id = b.business_id
            WHERE p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
            ORDER BY p.created_at ASC
            LIMIT $1 OFFSET $2
        `, [Number(limit), offset])

        const totalResult = await pool.query(`
            SELECT COUNT(*) as total 
            FROM payments p
            WHERE p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
        `)

        const total = parseInt(totalResult.rows[0].total)
        const totalPages = Math.ceil(total / Number(limit))

        res.status(200).json({
            message: 'Pagos pendientes obtenidos exitosamente',
            payments: payments.rows,
            pagination: {
                currentPage: Number(page),
                totalPages,
                total,
                limit: Number(limit)
            }
        })

    } catch (error) {
        console.error('Error al obtener pagos pendientes:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 OBTENER CUENTAS BANCARIAS DISPONIBLES
// =============================================

export const getBankAccounts = async (req: Request, res: Response) => {
    try {
        // Obtener cuentas bancarias configuradas para Venezuela
        const accounts = await pool.query(`
            SELECT 
                bank_name,
                account_number,
                account_holder,
                account_type,
                bank_code,
                identification_number,
                phone_number
            FROM bank_accounts
            WHERE country = 'VE' AND is_active = true
            ORDER BY bank_name
        `)

        res.status(200).json({
            message: 'Cuentas bancarias obtenidas exitosamente',
            accounts: accounts.rows,
            note: 'Realiza la transferencia a cualquiera de estas cuentas y guarda el comprobante'
        })

    } catch (error) {
        console.error('Error al obtener cuentas bancarias:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💰 OBTENER DETALLES DE PAGO POR TRANSFERENCIA
// =============================================

export const getBankTransferPaymentDetails = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const payment = await pool.query(`
            SELECT 
                p.*,
                r.status as reservation_status,
                s.title as service_title,
                b.business_name
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            JOIN business b ON s.business_id = b.business_id
            WHERE p.id = $1 AND p.payment_method = 'bank_transfer' 
            AND (r.client_id = $2 OR $2 = (SELECT id FROM login WHERE role = 'admin' LIMIT 1))
        `, [payment_id, userId])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado' })
        }

        res.status(200).json({
            message: 'Detalles del pago obtenidos exitosamente',
            payment: payment.rows[0]
        })

    } catch (error) {
        console.error('Error al obtener detalles del pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
