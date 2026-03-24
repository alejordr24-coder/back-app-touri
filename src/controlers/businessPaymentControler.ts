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
// 🏦 AGREGAR CUENTA BANCARIA (EMPRESA)
// =============================================

export const addBusinessBankAccount = async (req: AuthRequest, res: Response) => {
    try {
        const { 
            bank_name, 
            account_number, 
            account_holder, 
            account_type = 'corriente',
            currency,
            payment_method,
            phone_number,
            identification_number
        } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!bank_name || !account_number || !account_holder || !currency || !payment_method) {
            return res.status(400).json({ 
                error: 'bank_name, account_number, account_holder, currency y payment_method son requeridos' 
            })
        }

        // Verificar que el usuario sea una empresa y tenga un negocio
        const business = await pool.query(
            'SELECT business_id FROM business WHERE user_id = $1',
            [userId]
        )

        if (business.rows.length === 0) {
            return res.status(403).json({ error: 'Solo las empresas pueden agregar cuentas bancarias' })
        }

        // Agregar la cuenta bancaria (inactiva hasta aprobación del admin)
        const account = await pool.query(`
            INSERT INTO business_bank_accounts (
                business_id, bank_name, account_number, account_holder, 
                account_type, currency, payment_method, phone_number, identification_number
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
            RETURNING *
        `, [
            business.rows[0].business_id, bank_name, account_number, account_holder,
            account_type, currency, payment_method, phone_number, identification_number
        ])

        res.status(201).json({
            message: 'Cuenta bancaria agregada exitosamente. Esperando aprobación del administrador.',
            account: account.rows[0],
            next_steps: [
                'El administrador revisará tu cuenta bancaria',
                'Recibirás una notificación cuando sea aprobada',
                'Podrás recibir pagos una vez aprobada'
            ]
        })

    } catch (error) {
        console.error('Error al agregar cuenta bancaria:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 VER CUENTAS BANCARIAS (EMPRESA)
// =============================================

export const getBusinessBankAccounts = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el usuario sea una empresa
        const business = await pool.query(
            'SELECT business_id FROM business WHERE user_id = $1',
            [userId]
        )

        if (business.rows.length === 0) {
            return res.status(403).json({ error: 'Solo las empresas pueden ver sus cuentas bancarias' })
        }

        // Obtener cuentas bancarias de la empresa
        const accounts = await pool.query(`
            SELECT 
                id, bank_name, account_number, account_holder, account_type,
                currency, payment_method, phone_number, identification_number,
                is_active, is_verified, verification_notes, verified_at, created_at
            FROM business_bank_accounts 
            WHERE business_id = $1
            ORDER BY created_at DESC
        `, [business.rows[0].business_id])

        res.status(200).json({
            message: 'Cuentas bancarias obtenidas exitosamente',
            accounts: accounts.rows,
            summary: {
                total: accounts.rows.length,
                active: accounts.rows.filter(a => a.is_active && a.is_verified).length,
                pending: accounts.rows.filter(a => !a.is_verified).length
            }
        })

    } catch (error) {
        console.error('Error al obtener cuentas bancarias:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ VER CUENTAS BANCARIAS DISPONIBLES (CLIENTES)
// =============================================

export const getBusinessAvailableAccounts = async (req: Request, res: Response) => {
    try {
        const { business_id } = req.params

        if (!business_id) {
            return res.status(400).json({ error: 'business_id es requerido' })
        }

        // Obtener cuentas activas y verificadas de la empresa
        const accounts = await pool.query(`
            SELECT 
                id, bank_name, account_number, account_holder, account_type,
                currency, payment_method, phone_number
            FROM business_bank_accounts 
            WHERE business_id = $1 AND is_active = true AND is_verified = true
            ORDER BY currency, payment_method
        `, [business_id])

        if (accounts.rows.length === 0) {
            return res.status(404).json({ 
                error: 'Esta empresa no tiene cuentas bancarias disponibles para pagos' 
            })
        }

        res.status(200).json({
            message: 'Cuentas bancarias disponibles obtenidas exitosamente',
            business_id,
            accounts: accounts.rows,
            note: 'Puedes pagar a cualquiera de estas cuentas'
        })

    } catch (error) {
        console.error('Error al obtener cuentas disponibles:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💳 CREAR PAGO A EMPRESA (CLIENTE)
// =============================================

export const createBusinessPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { 
            reservation_id, 
            business_account_id,
            amount, 
            currency = 'VES',
            payment_method_type = 'transfer',
            reference_number,
            transaction_id,
            payment_proof_url,
            payment_date 
        } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!reservation_id || !business_account_id || !amount || !reference_number) {
            return res.status(400).json({ 
                error: 'reservation_id, business_account_id, amount y reference_number son requeridos' 
            })
        }

        // Verificar que la reserva exista y pertenezca al usuario
        const reservation = await pool.query(`
            SELECT r.*, s.title as service_title, s.business_id, s.price, s.category
            FROM reservations r
            JOIN services s ON r.service_id = s.id
            WHERE r.id = $1 AND r.client_id = $2 AND r.status = 'pending'
        `, [reservation_id, userId])

        if (reservation.rows.length === 0) {
            return res.status(404).json({ error: 'Reserva no encontrada o no está pendiente' })
        }

        // Verificar que la cuenta bancaria pertenezca a la empresa del servicio
        const account = await pool.query(`
            SELECT * FROM business_bank_accounts 
            WHERE id = $1 AND business_id = $2 AND is_active = true AND is_verified = true
        `, [business_account_id, reservation.rows[0].business_id])

        if (account.rows.length === 0) {
            return res.status(404).json({ error: 'Cuenta bancaria no válida o no disponible' })
        }

        // Obtener configuración de comisiones
        const commission = await pool.query(`
            SELECT commission_percentage 
            FROM commission_settings 
            WHERE (service_category = $1 OR service_category = 'default') AND is_active = true
            ORDER BY CASE WHEN service_category = $1 THEN 1 ELSE 2 END LIMIT 1
        `, [reservation.rows[0].category || 'default'])

        const commissionPercentage = commission.rows[0]?.commission_percentage || 0.05 // 5% por defecto
        const platformFee = amount * commissionPercentage
        const businessReceivedAmount = amount - platformFee

        // Guardar información del pago
        const payment = await pool.query(`
            INSERT INTO payments (
                reservation_id, 
                business_account_id,
                amount, 
                currency, 
                original_currency,
                original_amount,
                exchange_rate,
                converted_amount,
                business_received_amount,
                platform_fee,
                platform_fee_percentage,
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
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17, $18, $19, $20, $21)
            RETURNING *
        `, [
            reservation_id, 
            business_account_id,
            amount, 
            currency,
            currency,
            amount,
            1.0,
            amount,
            businessReceivedAmount,
            platformFee,
            commissionPercentage,
            'pending_confirmation', 
            'business_transfer', 
            payment_method_type,
            account.rows[0].bank_name, 
            account.rows[0].account_number, 
            account.rows[0].account_holder, 
            reference_number,
            transaction_id || null,
            payment_proof_url || null,
            payment_date || new Date()
        ])

        // Registrar comisión de la plataforma
        await pool.query(`
            INSERT INTO platform_commissions (
                payment_id, business_id, commission_amount, commission_percentage,
                original_amount, currency, status
            ) VALUES ($1, $2, $3, $4, $5, $6, $7)
        `, [
            payment.rows[0].id,
            reservation.rows[0].business_id,
            platformFee,
            commissionPercentage,
            amount,
            currency,
            'pending'
        ])

        res.status(201).json({
            message: 'Pago registrado exitosamente',
            payment: payment.rows[0],
            breakdown: {
                total_amount: amount,
                platform_fee: platformFee,
                business_received: businessReceivedAmount,
                commission_percentage: commissionPercentage * 100
            },
            account_info: {
                bank_name: account.rows[0].bank_name,
                account_number: account.rows[0].account_number,
                payment_method: account.rows[0].payment_method
            },
            next_steps: [
                'La empresa verificará tu pago',
                'Recibirás confirmación cuando sea verificada',
                'Tu reserva será activada tras la confirmación'
            ]
        })

    } catch (error) {
        console.error('Error al crear pago a empresa:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ EMPRESA CONFIRMA PAGO RECIBIDO
// =============================================

export const confirmBusinessPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { notes, verification_method = 'bank_app' } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el pago exista y pertenezca a una empresa del usuario
        const payment = await pool.query(`
            SELECT p.*, s.business_id
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            WHERE p.id = $1 AND p.payment_method = 'business_transfer' AND p.status = 'pending_confirmation'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no está pendiente de confirmación' })
        }

        // Verificar que el usuario sea dueño de la empresa
        const business = await pool.query(
            'SELECT business_id FROM business WHERE user_id = $1 AND business_id = $2',
            [userId, payment.rows[0].business_id]
        )

        if (business.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para confirmar este pago' })
        }

        // Iniciar transacción
        await pool.query('BEGIN')

        try {
            // Actualizar el pago como confirmado
            const updatedPayment = await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    business_verification_status = 'confirmed',
                    business_verification_date = CURRENT_TIMESTAMP,
                    business_notes = $1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
                RETURNING *
            `, [notes || null, payment_id])

            // Actualizar el estado de la reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [payment.rows[0].reservation_id])

            // Marcar comisión como cobrada
            await pool.query(`
                UPDATE platform_commissions 
                SET status = 'collected', collected_at = CURRENT_TIMESTAMP
                WHERE payment_id = $1
            `, [payment_id])

            await pool.query('COMMIT')

            res.status(200).json({
                message: 'Pago confirmado exitosamente',
                payment: updatedPayment.rows[0],
                verification: {
                    method: verification_method,
                    verified_at: new Date(),
                    notes: notes
                }
            })

        } catch (error) {
            await pool.query('ROLLBACK')
            throw error
        }

    } catch (error) {
        console.error('Error al confirmar pago de empresa:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ❌ EMPRESA RECHAZA PAGO
// =============================================

export const rejectBusinessPayment = async (req: AuthRequest, res: Response) => {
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

        // Verificar que el pago exista y pertenezca a una empresa del usuario
        const payment = await pool.query(`
            SELECT p.*, s.business_id
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            WHERE p.id = $1 AND p.payment_method = 'business_transfer' AND p.status = 'pending_confirmation'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no está pendiente de confirmación' })
        }

        // Verificar que el usuario sea dueño de la empresa
        const business = await pool.query(
            'SELECT business_id FROM business WHERE user_id = $1 AND business_id = $2',
            [userId, payment.rows[0].business_id]
        )

        if (business.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para rechazar este pago' })
        }

        // Actualizar el pago como rechazado
        const updatedPayment = await pool.query(`
            UPDATE payments 
            SET status = 'failed', 
                business_verification_status = 'rejected',
                business_verification_date = CURRENT_TIMESTAMP,
                business_notes = $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
            RETURNING *
        `, [rejection_reason, payment_id])

        // Cancelar la reserva
        await pool.query(`
            UPDATE reservations 
            SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
        `, [payment.rows[0].reservation_id])

        // Cancelar comisión
        await pool.query(`
            UPDATE platform_commissions 
            SET status = 'refunded'
            WHERE payment_id = $1
        `, [payment_id])

        res.status(200).json({
            message: 'Pago rechazado exitosamente',
            payment: updatedPayment.rows[0],
            rejection: {
                reason: rejection_reason,
                rejected_at: new Date()
            }
        })

    } catch (error) {
        console.error('Error al rechazar pago de empresa:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 VER PAGOS RECIBIDOS (EMPRESA)
// =============================================

export const getBusinessPayments = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10, status = 'all' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el usuario sea una empresa
        const business = await pool.query(
            'SELECT business_id FROM business WHERE user_id = $1',
            [userId]
        )

        if (business.rows.length === 0) {
            return res.status(403).json({ error: 'Solo las empresas pueden ver sus pagos' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        let query = `
            SELECT 
                p.*,
                r.client_id,
                l.username as client_username,
                l.email as client_email,
                s.title as service_title,
                bba.bank_name,
                bba.account_number,
                CASE 
                    WHEN p.business_verification_status = 'confirmed' THEN '✅ Confirmado'
                    WHEN p.business_verification_status = 'rejected' THEN '❌ Rechazado'
                    ELSE '⏳ Pendiente'
                END as verification_status_display
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN login l ON r.client_id = l.id
            JOIN services s ON r.service_id = s.id
            JOIN business_bank_accounts bba ON p.business_account_id = bba.id
            WHERE p.payment_method = 'business_transfer' AND s.business_id = $1
        `

        let countQuery = `
            SELECT COUNT(*) as total 
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            WHERE p.payment_method = 'business_transfer' AND s.business_id = $1
        `

        const params = [business.rows[0].business_id]

        if (status !== 'all') {
            query += ` AND p.business_verification_status = $${params.length + 1}`
            countQuery += ` AND p.business_verification_status = $${params.length + 1}`
            params.push(status as string)
        }

        query += ` ORDER BY p.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
        params.push(Number(limit), offset)

        const [payments, totalResult] = await Promise.all([
            pool.query(query, params),
            pool.query(countQuery, [business.rows[0].business_id])
        ])

        const total = parseInt(totalResult.rows[0].total)
        const totalPages = Math.ceil(total / Number(limit))

        res.status(200).json({
            message: 'Pagos obtenidos exitosamente',
            payments: payments.rows,
            pagination: {
                currentPage: Number(page),
                totalPages,
                total,
                limit: Number(limit)
            },
            summary: {
                total_received: payments.rows.reduce((sum, p) => sum + parseFloat(p.business_received_amount), 0),
                total_fees: payments.rows.reduce((sum, p) => sum + parseFloat(p.platform_fee), 0),
                pending: payments.rows.filter(p => p.business_verification_status === 'pending').length,
                confirmed: payments.rows.filter(p => p.business_verification_status === 'confirmed').length
            }
        })

    } catch (error) {
        console.error('Error al obtener pagos de empresa:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
