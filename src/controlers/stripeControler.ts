import Stripe from 'stripe'
import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// Inicializar Stripe
const stripe = new Stripe(process.env.STRIPE_SECRET_KEY || '', {
    apiVersion: '2024-06-20' as any
})

// =============================================
// 💳 CREAR INTENCIÓN DE PAGO (VISA/MASTERCARD)
// =============================================

export const createPaymentIntent = async (req: AuthRequest, res: Response) => {
    try {
        const { reservation_id, amount, currency = 'usd' } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!reservation_id || !amount) {
            return res.status(400).json({ error: 'reservation_id y amount son requeridos' })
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

        // Convertir amount a centavos (Stripe trabaja en centavos)
        const amountInCents = Math.round(amount * 100)

        // Crear Payment Intent en Stripe
        const paymentIntent = await stripe.paymentIntents.create({
            amount: amountInCents,
            currency: currency.toLowerCase(),
            metadata: {
                reservation_id: reservation_id.toString(),
                user_id: userId.toString(),
                service_title: reservation.rows[0].service_title,
                business_id: reservation.rows[0].business_id.toString()
            },
            automatic_payment_methods: {
                enabled: true
            }
        })

        // Guardar información preliminar del pago en la base de datos
        const payment = await pool.query(`
            INSERT INTO payments (
                reservation_id, 
                amount, 
                currency, 
                status, 
                payment_method, 
                stripe_payment_intent_id,
                created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
            RETURNING *
        `, [
            reservation_id, 
            amount, 
            currency.toUpperCase(), 
            'pending', 
            'stripe',
            paymentIntent.id
        ])

        res.status(201).json({
            message: 'Intención de pago creada exitosamente',
            paymentIntent: {
                id: paymentIntent.id,
                client_secret: paymentIntent.client_secret,
                amount: paymentIntent.amount,
                currency: paymentIntent.currency
            },
            payment: payment.rows[0],
            service_info: {
                title: reservation.rows[0].service_title,
                business_id: reservation.rows[0].business_id
            }
        })

    } catch (error) {
        console.error('Error al crear payment intent:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ CONFIRMAR PAGO CON STRIPE
// =============================================

export const confirmStripePayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_intent_id, payment_method_id } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!payment_intent_id) {
            return res.status(400).json({ error: 'payment_intent_id es requerido' })
        }

        // Confirmar el Payment Intent
        const paymentIntent = await stripe.paymentIntents.confirm(payment_intent_id, {
            payment_method: payment_method_id
        })

        if (paymentIntent.status === 'succeeded') {
            // Obtener el charge del payment intent
            const charges = await stripe.charges.list({ payment_intent: paymentIntent.id })
            const charge = charges.data[0]

            // Actualizar el pago en la base de datos
            const updatedPayment = await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    stripe_payment_intent_id = $1,
                    stripe_charge_id = $2,
                    updated_at = CURRENT_TIMESTAMP
                WHERE stripe_payment_intent_id = $1
                RETURNING *
            `, [paymentIntent.id, charge?.id])

            // Actualizar el estado de la reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentIntent.metadata.reservation_id])

            res.status(200).json({
                message: 'Pago confirmado exitosamente',
                payment: updatedPayment.rows[0],
                paymentIntent: {
                    id: paymentIntent.id,
                    status: paymentIntent.status,
                    amount: paymentIntent.amount,
                    currency: paymentIntent.currency
                }
            })
        } else {
            res.status(400).json({
                error: 'El pago no pudo ser confirmado',
                status: paymentIntent.status
            })
        }

    } catch (error) {
        console.error('Error al confirmar pago Stripe:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 🔄 WEBHOOK DE STRIPE (NOTIFICACIONES)
// =============================================

export const stripeWebhook = async (req: Request, res: Response) => {
    const sig = req.headers['stripe-signature']
    const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET

    if (!sig || !webhookSecret) {
        return res.status(400).json({ error: 'Firma del webhook no válida' })
    }

    let event: Stripe.Event

    try {
        event = stripe.webhooks.constructEvent(req.body, sig, webhookSecret)
    } catch (err: any) {
        console.log(`Error de webhook: ${err.message}`)
        return res.status(400).send(`Webhook Error: ${err.message}`)
    }

    // Manejar diferentes tipos de eventos
    switch (event.type) {
        case 'payment_intent.succeeded':
            const paymentIntent = event.data.object as Stripe.PaymentIntent
            
            // Obtener los charges del payment intent
            const charges = await stripe.charges.list({ payment_intent: paymentIntent.id })
            const chargeId = charges.data[0]?.id
            
            // Actualizar pago en la base de datos
            await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    stripe_charge_id = $1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE stripe_payment_intent_id = $2
            `, [chargeId, paymentIntent.id])

            // Actualizar reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentIntent.metadata.reservation_id])

            console.log(`Pago exitoso: ${paymentIntent.id}`)
            break

        case 'payment_intent.payment_failed':
            const failedPayment = event.data.object as Stripe.PaymentIntent
            
            await pool.query(`
                UPDATE payments 
                SET status = 'failed', 
                    updated_at = CURRENT_TIMESTAMP
                WHERE stripe_payment_intent_id = $1
            `, [failedPayment.id])

            console.log(`Pago fallido: ${failedPayment.id}`)
            break

        case 'charge.dispute.created':
            const dispute = event.data.object as Stripe.Dispute
            console.log(`Disputa creada: ${dispute.id}`)
            // Aquí podrías enviar notificación al admin
            break

        default:
            console.log(`Evento no manejado: ${event.type}`)
    }

    res.json({ received: true })
}

// =============================================
// 💳 OBTENER MÉTODOS DE PAGO DEL CLIENTE
// =============================================

export const getPaymentMethods = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // En un caso real, aquí obtendrías los métodos guardados del cliente
        // Por ahora, devolvemos los métodos aceptados
        const acceptedMethods = [
            {
                type: 'card',
                brands: ['visa', 'mastercard', 'amex', 'discover'],
                description: 'Tarjetas de crédito y débito'
            },
            {
                type: 'apple_pay',
                description: 'Apple Pay'
            },
            {
                type: 'google_pay',
                description: 'Google Pay'
            }
        ]

        res.status(200).json({
            message: 'Métodos de pago obtenidos exitosamente',
            payment_methods: acceptedMethods,
            stripe_publishable_key: process.env.STRIPE_PUBLISHABLE_KEY
        })

    } catch (error) {
        console.error('Error al obtener métodos de pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💰 REEMBOLSAR PAGO
// =============================================

export const refundStripePayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { reason, amount } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Obtener información del pago
        const payment = await pool.query(`
            SELECT * FROM payments 
            WHERE id = $1 AND payment_method = 'stripe' AND status = 'succeeded'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no puede ser reembolsado' })
        }

        const stripeChargeId = payment.rows[0].stripe_charge_id
        if (!stripeChargeId) {
            return res.status(400).json({ error: 'No se encontró el cargo de Stripe para reembolsar' })
        }

        // Crear reembolso en Stripe
        const refundParams: any = {
            payment_intent: stripeChargeId,
            reason: reason || 'requested_by_customer'
        }
        
        if (amount) {
            refundParams.amount = Math.round(amount * 100)
        }
        
        const refund = await stripe.refunds.create(refundParams)

        // Actualizar el pago en la base de datos
        await pool.query(`
            UPDATE payments 
            SET status = 'refunded', 
                stripe_refund_id = $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
        `, [refund.id, payment_id])

        // Actualizar la reserva
        await pool.query(`
            UPDATE reservations 
            SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
        `, [payment.rows[0].reservation_id])

        res.status(200).json({
            message: 'Reembolso procesado exitosamente',
            refund: {
                id: refund.id,
                amount: refund.amount / 100,
                currency: refund.currency,
                status: refund.status
            }
        })

    } catch (error) {
        console.error('Error al procesar reembolso:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 OBTENER DETALLES DE PAGO STRIPE
// =============================================

export const getStripePaymentDetails = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Obtener pago de la base de datos
        const payment = await pool.query(`
            SELECT p.*, r.client_id, s.title as service_title, b.business_name
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            JOIN business b ON s.business_id = b.business_id
            WHERE p.id = $1 AND p.payment_method = 'stripe'
            AND (r.client_id = $2 OR $2 = (SELECT id FROM login WHERE role = 'admin' LIMIT 1))
        `, [payment_id, userId])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado' })
        }

        let stripeDetails = null

        // Si hay un payment_intent_id, obtener detalles de Stripe
        if (payment.rows[0].stripe_payment_intent_id) {
            try {
                const paymentIntent = await stripe.paymentIntents.retrieve(
                    payment.rows[0].stripe_payment_intent_id
                )
                stripeDetails = {
                    id: paymentIntent.id,
                    status: paymentIntent.status,
                    amount: paymentIntent.amount / 100,
                    currency: paymentIntent.currency,
                    created: new Date(paymentIntent.created * 1000),
                    payment_method: paymentIntent.payment_method
                }
            } catch (error) {
                console.error('Error al obtener detalles de Stripe:', error)
            }
        }

        res.status(200).json({
            message: 'Detalles del pago obtenidos exitosamente',
            payment: payment.rows[0],
            stripe_details: stripeDetails
        })

    } catch (error) {
        console.error('Error al obtener detalles del pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
