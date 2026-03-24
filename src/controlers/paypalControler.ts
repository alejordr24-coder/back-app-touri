import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import '@paypal/checkout-server-sdk'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// Configuración de PayPal
const PAYPAL_CLIENT_ID = process.env.PAYPAL_CLIENT_ID || ''
const PAYPAL_CLIENT_SECRET = process.env.PAYPAL_CLIENT_SECRET || ''
const PAYPAL_ENVIRONMENT = process.env.PAYPAL_ENVIRONMENT || 'sandbox' // 'sandbox' o 'live'

// Inicializar PayPal SDK
const paypalClient = () => {
    return PAYPAL_ENVIRONMENT === 'live' 
        ? require('@paypal/checkout-server-sdk').core.LiveEnvironment(PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET)
        : require('@paypal/checkout-server-sdk').core.SandboxEnvironment(PAYPAL_CLIENT_ID, PAYPAL_CLIENT_SECRET)
}

const client = () => {
    return new (require('@paypal/checkout-server-sdk').core.PayPalHttpClient)(paypalClient())
}

// =============================================
// 💳 CREAR ORDEN DE PAGO
// =============================================

export const createPayPalOrder = async (req: AuthRequest, res: Response) => {
    try {
        const { reservation_id, amount, currency = 'USD' } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!reservation_id || !amount) {
            return res.status(400).json({ error: 'reservation_id y amount son requeridos' })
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

        // Crear orden en PayPal
        const request = new (require('@paypal/checkout-server-sdk').orders.OrdersCreateRequest)()
        request.prefer("return=representation")
        request.requestBody({
            intent: 'CAPTURE',
            purchase_units: [{
                reference_id: reservation_id.toString(),
                description: `Pago por reserva: ${reservation.rows[0].service_title}`,
                amount: {
                    currency_code: currency,
                    value: amount.toString()
                },
                custom_id: userId.toString()
            }],
            application_context: {
                brand_name: 'LoginApp',
                landing_page: 'BILLING',
                user_action: 'PAY_NOW',
                return_url: `${process.env.FRONTEND_URL}/payment/success`,
                cancel_url: `${process.env.FRONTEND_URL}/payment/cancel`
            }
        })

        const order = await client().execute(request)

        // Guardar información del pago en la base de datos
        await pool.query(`
            INSERT INTO payments (reservation_id, paypal_order_id, amount, currency, status, payment_method)
            VALUES ($1, $2, $3, $4, 'pending', 'paypal')
            RETURNING *
        `, [reservation_id, order.result.id, amount, currency])

        res.status(201).json({
            message: 'Orden de PayPal creada exitosamente',
            order: order.result,
            approvalUrl: order.result.links.find((link: any) => link.rel === 'approve')?.href
        })

    } catch (error) {
        console.error('Error al crear orden PayPal:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ CAPTURAR PAGO (APROBACIÓN)
// =============================================

export const capturePayPalPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { orderID } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!orderID) {
            return res.status(400).json({ error: 'orderID es requerido' })
        }

        // Capturar el pago
        const request = new (require('@paypal/checkout-server-sdk').orders.OrdersCaptureRequest)(orderID)
        const capture = await client().execute(request)

        if (capture.result.status === 'COMPLETED') {
            // Actualizar el pago en la base de datos
            const paymentUpdate = await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', paypal_capture_id = $1, updated_at = CURRENT_TIMESTAMP
                WHERE paypal_order_id = $2
                RETURNING *
            `, [capture.result.id, orderID])

            if (paymentUpdate.rows.length > 0) {
                // Actualizar el estado de la reserva
                await pool.query(`
                    UPDATE reservations 
                    SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                    WHERE id = (SELECT reservation_id FROM payments WHERE paypal_order_id = $1)
                `, [orderID])

                res.status(200).json({
                    message: 'Pago capturado exitosamente',
                    payment: paymentUpdate.rows[0],
                    capture: capture.result
                })
            } else {
                res.status(404).json({ error: 'Pago no encontrado' })
            }
        } else {
            res.status(400).json({
                error: 'El pago no pudo ser completado',
                status: capture.result.status
            })
        }

    } catch (error) {
        console.error('Error al capturar pago PayPal:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 OBTENER DETALLES DE ORDEN
// =============================================

export const getPayPalOrderDetails = async (req: AuthRequest, res: Response) => {
    try {
        const { orderID } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Obtener detalles de la orden desde PayPal
        const request = new (require('@paypal/checkout-server-sdk').orders.OrdersGetRequest)(orderID)
        const order = await client().execute(request)

        // Obtener información adicional de nuestra base de datos
        const paymentInfo = await pool.query(`
            SELECT p.*, r.status as reservation_status, s.title as service_title
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            WHERE p.paypal_order_id = $1 AND r.client_id = $2
        `, [orderID, userId])

        res.status(200).json({
            message: 'Detalles de orden obtenidos exitosamente',
            paypalOrder: order.result,
            paymentInfo: paymentInfo.rows[0] || null
        })

    } catch (error) {
        console.error('Error al obtener detalles de orden PayPal:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💰 REEMBOLSAR PAGO
// =============================================

export const refundPayPalPayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { reason } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el pago exista y pertenezca al usuario
        const payment = await pool.query(`
            SELECT p.*, r.client_id
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            WHERE p.id = $1 AND r.client_id = $2 AND p.status = 'succeeded'
        `, [payment_id, userId])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no se puede reembolsar' })
        }

        // Crear solicitud de reembolso
        const request = new (require('@paypal/checkout-server-sdk').payments.CapturesRefundRequest)(
            payment.rows[0].paypal_capture_id,
            payment.rows[0].paypal_order_id
        )

        request.requestBody({
            reason: reason || 'Reembolso solicitado por el cliente'
        })

        const refund = await client().execute(request)

        if (refund.result.status === 'COMPLETED') {
            // Actualizar el estado del pago
            await pool.query(`
                UPDATE payments 
                SET status = 'refunded', refund_id = $1, updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [refund.result.id, payment_id])

            // Actualizar el estado de la reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [payment.rows[0].reservation_id])

            res.status(200).json({
                message: 'Reembolso procesado exitosamente',
                refund: refund.result
            })
        } else {
            res.status(400).json({
                error: 'El reembolso no pudo ser procesado',
                status: refund.result.status
            })
        }

    } catch (error) {
        console.error('Error al procesar reembolso PayPal:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 OBTENER HISTORIAL DE PAGOS DEL USUARIO
// =============================================

export const getUserPayments = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId
        const { page = 1, limit = 10, status = 'all' } = req.query

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const offset = (Number(page) - 1) * Number(limit)

        let query = `
            SELECT 
                p.*,
                r.status as reservation_status,
                s.title as service_title,
                b.business_name
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            JOIN business b ON s.business_id = b.business_id
            WHERE r.client_id = $1
        `

        let countQuery = 'SELECT COUNT(*) as total FROM payments p JOIN reservations r ON p.reservation_id = r.id WHERE r.client_id = $1'

        const params = [userId]

        if (status !== 'all') {
            query += ` AND p.status = $${params.length + 1}`
            countQuery += ` AND p.status = $${params.length + 1}`
            params.push(status as string)
        }

        query += ` ORDER BY p.created_at DESC LIMIT $${params.length + 1} OFFSET $${params.length + 2}`
        params.push(Number(limit), offset)

        const [payments, countResult] = await Promise.all([
            pool.query(query, params),
            pool.query(countQuery, [userId])
        ])

        const total = parseInt(countResult.rows[0].total)
        const totalPages = Math.ceil(total / Number(limit))

        res.status(200).json({
            message: 'Pagos obtenidos exitosamente',
            payments: payments.rows,
            pagination: {
                currentPage: Number(page),
                totalPages,
                total,
                limit: Number(limit)
            }
        })

    } catch (error) {
        console.error('Error al obtener pagos del usuario:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
