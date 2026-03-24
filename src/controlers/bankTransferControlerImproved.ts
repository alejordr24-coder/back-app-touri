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
// 💱 OBTENER TASAS DE CAMBIO ACTUALES
// =============================================

export const getExchangeRates = async (req: Request, res: Response) => {
    try {
        const rates = await pool.query(`
            SELECT * FROM exchange_rates 
            WHERE valid_until > CURRENT_TIMESTAMP 
            ORDER BY valid_from DESC
        `)

        res.status(200).json({
            message: 'Tasas de cambio obtenidas exitosamente',
            rates: rates.rows,
            timestamp: new Date()
        })

    } catch (error) {
        console.error('Error al obtener tasas de cambio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 🏦 INICIAR PAGO POR TRANSFERENCIA (MEJORADO)
// =============================================

export const createBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { 
            reservation_id, 
            amount, 
            currency = 'VES',
            payment_method_type = 'transfer',
            bank_name, 
            account_number, 
            account_holder, 
            reference_number, 
            transaction_id,
            payment_proof_url,
            payment_date 
        } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!reservation_id || !amount || !currency || !bank_name || !reference_number) {
            return res.status(400).json({ 
                error: 'reservation_id, amount, currency, bank_name y reference_number son requeridos' 
            })
        }

        // Verificar que la moneda sea válida
        if (!['USD', 'VES'].includes(currency.toUpperCase())) {
            return res.status(400).json({ error: 'Moneda no válida. Solo USD y VES' })
        }

        // Verificar que la reserva exista y pertenezca al usuario
        const reservation = await pool.query(`
            SELECT r.*, s.title as service_title, s.business_id, s.price
            FROM reservations r
            JOIN services s ON r.service_id = s.id
            WHERE r.id = $1 AND r.client_id = $2 AND r.status = 'pending'
        `, [reservation_id, userId])

        if (reservation.rows.length === 0) {
            return res.status(404).json({ error: 'Reserva no encontrada o no está pendiente' })
        }

        // Obtener tasa de cambio si es necesario
        let exchangeRate = 1.0
        let convertedAmount = amount
        let originalCurrency = currency.toUpperCase()
        let finalCurrency = currency.toUpperCase()

        // Si el pago es en USD pero el sistema usa VES (o viceversa)
        if (currency.toUpperCase() === 'USD' && reservation.rows[0].price < 1000) {
            // Probablemente el precio está en VES, necesitamos convertir
            const rateResult = await pool.query(`
                SELECT rate FROM exchange_rates 
                WHERE from_currency = 'USD' AND to_currency = 'VES' 
                AND valid_until > CURRENT_TIMESTAMP
                ORDER BY valid_from DESC LIMIT 1
            `)

            if (rateResult.rows.length > 0) {
                exchangeRate = rateResult.rows[0].rate
                convertedAmount = amount * exchangeRate
                finalCurrency = 'VES'
            }
        }

        // Guardar información del pago mejorada
        const payment = await pool.query(`
            INSERT INTO payments (
                reservation_id, 
                amount, 
                currency, 
                original_currency,
                original_amount,
                exchange_rate,
                converted_amount,
                status, 
                payment_method, 
                payment_method_type,
                bank_name, 
                account_number, 
                account_holder, 
                reference_number,
                transaction_id,
                payment_proof_url,
                payment_date
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17)
            RETURNING *
        `, [
            reservation_id, 
            convertedAmount, 
            finalCurrency,
            originalCurrency,
            amount,
            exchangeRate,
            convertedAmount,
            'pending_confirmation', 
            'bank_transfer', 
            payment_method_type,
            bank_name, 
            account_number, 
            account_holder || null, 
            reference_number,
            transaction_id || null,
            payment_proof_url || null,
            payment_date || new Date()
        ])

        res.status(201).json({
            message: 'Solicitud de pago por transferencia registrada exitosamente',
            payment: payment.rows[0],
            conversion_info: exchangeRate !== 1.0 ? {
                original: { amount, currency: originalCurrency },
                converted: { amount: convertedAmount, currency: finalCurrency },
                rate: exchangeRate
            } : null,
            next_steps: [
                'El administrador revisará tu pago en la app bancaria',
                'Recibirás una notificación cuando sea confirmado',
                'Tu reserva será activada tras la confirmación',
                'El proceso de verificación puede tomar 24-48 horas'
            ]
        })

    } catch (error) {
        console.error('Error al crear pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ CONFIRMAR PAGO CON VERIFICACIÓN BANCARIA (MEJORADO)
// =============================================

export const confirmBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { 
            notes, 
            verification_method = 'bank_app',
            bank_account_checked,
            verification_result = 'confirmed',
            verification_details,
            bank_balance_snapshot,
            verification_screenshot_url
        } = req.body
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

        // Iniciar transacción
        await pool.query('BEGIN')

        try {
            // Actualizar el pago como confirmado
            const updatedPayment = await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    confirmed_by = $1, 
                    confirmed_at = CURRENT_TIMESTAMP,
                    verification_status = 'verified',
                    verification_notes = $2,
                    bank_verification_date = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $3
                RETURNING *
            `, [userId, notes || null, payment_id])

            // Registrar verificación bancaria
            await pool.query(`
                INSERT INTO bank_verifications (
                    payment_id, admin_id, verification_method, bank_account_checked,
                    verification_result, verification_details, bank_balance_snapshot,
                    verification_screenshot_url, notes
                ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            `, [
                payment_id, userId, verification_method, bank_account_checked,
                verification_result, verification_details, bank_balance_snapshot,
                verification_screenshot_url, notes
            ])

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
            `, [userId, 'confirm_bank_transfer', 'payment', payment_id, notes || 'Pago confirmado con verificación bancaria'])

            await pool.query('COMMIT')

            res.status(200).json({
                message: 'Pago confirmado exitosamente con verificación bancaria',
                payment: updatedPayment.rows[0],
                verification: {
                    method: verification_method,
                    result: verification_result,
                    verified_at: new Date()
                }
            })

        } catch (error) {
            await pool.query('ROLLBACK')
            throw error
        }

    } catch (error) {
        console.error('Error al confirmar pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ❌ RECHAZAR PAGO CON DETALLES (MEJORADO)
// =============================================

export const rejectBankTransferPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { rejection_reason, verification_details, verification_result = 'not_found' } = req.body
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

        // Iniciar transacción
        await pool.query('BEGIN')

        try {
            // Actualizar el pago como rechazado
            const updatedPayment = await pool.query(`
                UPDATE payments 
                SET status = 'failed', 
                    rejected_by = $1, 
                    rejected_at = CURRENT_TIMESTAMP,
                    rejection_reason = $2,
                    verification_status = 'rejected',
                    verification_notes = $3,
                    bank_verification_date = CURRENT_TIMESTAMP,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $4
                RETURNING *
            `, [userId, rejection_reason, verification_details, payment_id])

            // Registrar verificación bancaria
            await pool.query(`
                INSERT INTO bank_verifications (
                    payment_id, admin_id, verification_method, verification_result,
                    verification_details, notes
                ) VALUES ($1, $2, $3, $4, $5, $6)
            `, [payment_id, userId, 'manual_rejection', verification_result, verification_details, rejection_reason])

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

            await pool.query('COMMIT')

            res.status(200).json({
                message: 'Pago rechazado exitosamente',
                payment: updatedPayment.rows[0],
                rejection: {
                    reason: rejection_reason,
                    verification_result: verification_result,
                    details: verification_details
                }
            })

        } catch (error) {
            await pool.query('ROLLBACK')
            throw error
        }

    } catch (error) {
        console.error('Error al rechazar pago por transferencia:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 OBTENER MÉTODOS DE PAGO DISPONIBLES
// =============================================

export const getPaymentMethods = async (req: Request, res: Response) => {
    try {
        const { currency } = req.query

        let query = `
            SELECT * FROM payment_methods_config 
            WHERE is_active = true
        `
        const params = []

        if (currency) {
            query += ` AND currency = $1`
            params.push(currency as string)
        }

        query += ` ORDER BY currency, method_name`

        const methods = await pool.query(query, params)

        res.status(200).json({
            message: 'Métodos de pago obtenidos exitosamente',
            methods: methods.rows,
            note: 'Cada método tiene sus propios requisitos y límites'
        })

    } catch (error) {
        console.error('Error al obtener métodos de pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 OBTENER PAGOS PENDIENTES CON DETALLES (MEJORADO)
// =============================================

export const getPendingBankTransfers = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10, currency = 'all' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        let query = `
            SELECT 
                p.*,
                r.client_id,
                l.username as client_username,
                l.email as client_email,
                s.title as service_title,
                b.business_name,
                pmc.method_name as payment_method_display,
                CASE 
                    WHEN p.verification_status = 'verified' THEN '✅ Verificado'
                    WHEN p.verification_status = 'rejected' THEN '❌ Rechazado'
                    ELSE '⏳ Pendiente'
                END as verification_status_display
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN login l ON r.client_id = l.id
            JOIN services s ON r.service_id = s.id
            JOIN business b ON s.business_id = b.business_id
            LEFT JOIN payment_methods_config pmc ON pmc.method_name = p.payment_method
            WHERE p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
        `

        let countQuery = `
            SELECT COUNT(*) as total 
            FROM payments p
            WHERE p.payment_method = 'bank_transfer' AND p.status = 'pending_confirmation'
        `

        const params = []

        if (currency !== 'all') {
            query += ` AND p.currency = $${params.length + 1}`
            countQuery += ` AND p.currency = $${params.length + 1}`
            params.push(currency as string)
        }

        query += ` ORDER BY p.created_at ASC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
        params.push(Number(limit), offset)

        const [payments, totalResult] = await Promise.all([
            pool.query(query, params),
            pool.query(countQuery, params.slice(0, -2))
        ])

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
            },
            summary: {
                total_pending: total,
                pending_ves: payments.rows.filter(p => p.currency === 'VES').length,
                pending_usd: payments.rows.filter(p => p.currency === 'USD').length
            }
        })

    } catch (error) {
        console.error('Error al obtener pagos pendientes:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
