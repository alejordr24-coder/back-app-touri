import crypto from 'crypto'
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
// 💰 CREAR PAGO BINANCE PAY
// =============================================

export const createBinancePayment = async (req: AuthRequest, res: Response) => {
    try {
        const { reservation_id, amount, currency = 'USDT' } = req.body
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

        // Generar orden de pago (simulado)
        const orderId = `BINANCE_${Date.now()}_${reservation_id}`
        const expireTime = new Date(Date.now() + 15 * 60 * 1000) // 15 minutos

        // Calcular comisión de Binance (1% aprox)
        const binanceFee = amount * 0.01
        const totalAmount = amount + binanceFee

        // Guardar información del pago en la base de datos
        const payment = await pool.query(`
            INSERT INTO payments (
                reservation_id, 
                amount, 
                currency, 
                status, 
                payment_method, 
                binance_order_id,
                binance_expire_time,
                binance_fee,
                created_at
            ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, CURRENT_TIMESTAMP)
            RETURNING *
        `, [
            reservation_id, 
            totalAmount, 
            currency.toUpperCase(), 
            'pending', 
            'binance',
            orderId,
            expireTime,
            binanceFee
        ])

        // Generar QR code URL (simulado)
        const qrCodeUrl = `https://chart.googleapis.com/chart?chs=300x300&cht=qr&chl=${orderId}`

        res.status(201).json({
            message: 'Orden de pago Binance creada exitosamente',
            payment: payment.rows[0],
            binance_order: {
                order_id: orderId,
                amount: totalAmount,
                currency: currency.toUpperCase(),
                expire_time: expireTime,
                qr_code_url: qrCodeUrl,
                payment_address: `0x${crypto.randomBytes(20).toString('hex')}`, // Dirección simulada
                network: currency === 'USDT' ? 'TRC20' : 'BEP20'
            },
            service_info: {
                title: reservation.rows[0].service_title,
                business_id: reservation.rows[0].business_id
            },
            instructions: [
                'Escanea el código QR con tu app de Binance',
                'Envía el monto exacto especificado',
                'El pago se confirmará automáticamente',
                'La orden expira en 15 minutos'
            ]
        })

    } catch (error) {
        console.error('Error al crear pago Binance:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// ✅ VERIFICAR PAGO BINANCE
// =============================================

export const verifyBinancePayment = async (req: AuthRequest, res: Response) => {
    try {
        const { order_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Buscar el pago en la base de datos
        const payment = await pool.query(`
            SELECT p.*, r.client_id, s.title as service_title
            FROM payments p
            JOIN reservations r ON p.reservation_id = r.id
            JOIN services s ON r.service_id = s.id
            WHERE p.binance_order_id = $1 AND p.payment_method = 'binance'
            AND (r.client_id = $2 OR $2 = (SELECT id FROM login WHERE role = 'admin' LIMIT 1))
        `, [order_id as string, userId])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Orden no encontrada' })
        }

        const paymentData = payment.rows[0]

        // Verificar si la orden expiró
        if (new Date() > new Date(paymentData.binance_expire_time)) {
            await pool.query(`
                UPDATE payments 
                SET status = 'expired', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentData.id])

            return res.status(400).json({
                error: 'La orden de pago ha expirado',
                status: 'expired'
            })
        }

        // Simulación de verificación con Binance API
        // En producción, aquí harías una llamada real a la API de Binance
        const isPaid = await simulateBinanceVerification(order_id as string)

        if (isPaid) {
            // Actualizar el pago como confirmado
            const updatedPayment = await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    binance_transaction_id = $1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
                RETURNING *
            `, [`txn_${Date.now()}`, paymentData.id])

            // Actualizar el estado de la reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentData.reservation_id])

            res.status(200).json({
                message: 'Pago confirmado exitosamente',
                payment: updatedPayment.rows[0],
                transaction_id: `txn_${Date.now()}`,
                confirmed_at: new Date()
            })
        } else {
            res.status(200).json({
                message: 'Pago pendiente de confirmación',
                payment: paymentData,
                status: 'pending',
                time_remaining: Math.max(0, new Date(paymentData.binance_expire_time).getTime() - Date.now())
            })
        }

    } catch (error) {
        console.error('Error al verificar pago Binance:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 🔄 WEBHOOK BINANCE (SIMULADO)
// =============================================

export const binanceWebhook = async (req: Request, res: Response) => {
    try {
        const { order_id, status, transaction_id, amount } = req.body

        if (!order_id || !status) {
            return res.status(400).json({ error: 'Datos del webhook incompletos' })
        }

        // Buscar el pago
        const payment = await pool.query(`
            SELECT * FROM payments 
            WHERE binance_order_id = $1 AND payment_method = 'binance'
        `, [order_id as string])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Orden no encontrada' })
        }

        const paymentData = payment.rows[0]

        if (status === 'paid' && paymentData.status === 'pending') {
            // Actualizar el pago como confirmado
            await pool.query(`
                UPDATE payments 
                SET status = 'succeeded', 
                    binance_transaction_id = $1,
                    updated_at = CURRENT_TIMESTAMP
                WHERE id = $2
            `, [transaction_id, paymentData.id])

            // Actualizar la reserva
            await pool.query(`
                UPDATE reservations 
                SET status = 'confirmed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentData.reservation_id])

            console.log(`Pago Binance confirmado: ${order_id}`)
        } else if (status === 'failed') {
            await pool.query(`
                UPDATE payments 
                SET status = 'failed', updated_at = CURRENT_TIMESTAMP
                WHERE id = $1
            `, [paymentData.id])

            console.log(`Pago Binance fallido: ${order_id}`)
        }

        res.json({ received: true })

    } catch (error) {
        console.error('Error en webhook Binance:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💰 REEMBOLSAR PAGO BINANCE
// =============================================

export const refundBinancePayment = async (req: AuthRequest, res: Response) => {
    try {
        const { payment_id } = req.params
        const { reason } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Obtener información del pago
        const payment = await pool.query(`
            SELECT * FROM payments 
            WHERE id = $1 AND payment_method = 'binance' AND status = 'succeeded'
        `, [payment_id])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado o no puede ser reembolsado' })
        }

        // Simular reembolso con Binance
        const refundId = `refund_${Date.now()}`

        // Actualizar el pago en la base de datos
        await pool.query(`
            UPDATE payments 
            SET status = 'refunded', 
                binance_refund_id = $1,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = $2
        `, [refundId, payment_id])

        // Actualizar la reserva
        await pool.query(`
            UPDATE reservations 
            SET status = 'cancelled', updated_at = CURRENT_TIMESTAMP
            WHERE id = $1
        `, [payment.rows[0].reservation_id])

        res.status(200).json({
            message: 'Reembolso procesado exitosamente',
            refund: {
                id: refundId,
                amount: payment.rows[0].amount,
                currency: payment.rows[0].currency,
                status: 'processed',
                reason: reason || 'requested_by_customer'
            }
        })

    } catch (error) {
        console.error('Error al procesar reembolso Binance:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 OBTENER DETALLES DE PAGO BINANCE
// =============================================

export const getBinancePaymentDetails = async (req: AuthRequest, res: Response) => {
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
            WHERE p.id = $1 AND p.payment_method = 'binance'
            AND (r.client_id = $2 OR $2 = (SELECT id FROM login WHERE role = 'admin' LIMIT 1))
        `, [payment_id, userId])

        if (payment.rows.length === 0) {
            return res.status(404).json({ error: 'Pago no encontrado' })
        }

        const paymentData = payment.rows[0]

        // Calcular tiempo restante
        const timeRemaining = paymentData.status === 'pending' 
            ? Math.max(0, new Date(paymentData.binance_expire_time).getTime() - Date.now())
            : 0

        res.status(200).json({
            message: 'Detalles del pago obtenidos exitosamente',
            payment: paymentData,
            binance_details: {
                order_id: paymentData.binance_order_id,
                expire_time: paymentData.binance_expire_time,
                time_remaining: timeRemaining,
                is_expired: timeRemaining === 0 && paymentData.status === 'pending',
                fee: paymentData.binance_fee
            }
        })

    } catch (error) {
        console.error('Error al obtener detalles del pago:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📋 OBTENER CRIPTOMONEDAS SOPORTADAS
// =============================================

export const getSupportedCryptocurrencies = async (req: Request, res: Response) => {
    try {
        const cryptocurrencies = [
            {
                symbol: 'USDT',
                name: 'Tether',
                network: 'TRC20',
                min_amount: 1,
                max_amount: 10000,
                fee_percentage: 0.01,
                confirmation_time: '1-5 minutos'
            },
            {
                symbol: 'USDC',
                name: 'USD Coin',
                network: 'BEP20',
                min_amount: 1,
                max_amount: 10000,
                fee_percentage: 0.01,
                confirmation_time: '1-3 minutos'
            },
            {
                symbol: 'BUSD',
                name: 'Binance USD',
                network: 'BEP20',
                min_amount: 1,
                max_amount: 10000,
                fee_percentage: 0.01,
                confirmation_time: '1-3 minutos'
            },
            {
                symbol: 'BNB',
                name: 'Binance Coin',
                network: 'BEP20',
                min_amount: 0.01,
                max_amount: 10,
                fee_percentage: 0.01,
                confirmation_time: '1-2 minutos'
            },
            {
                symbol: 'BTC',
                name: 'Bitcoin',
                network: 'BTC',
                min_amount: 0.0001,
                max_amount: 1,
                fee_percentage: 0.01,
                confirmation_time: '10-60 minutos'
            }
        ]

        res.status(200).json({
            message: 'Criptomonedas soportadas obtenidas exitosamente',
            cryptocurrencies,
            note: 'Todas las transacciones son procesadas a través de Binance Pay'
        })

    } catch (error) {
        console.error('Error al obtener criptomonedas soportadas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 🔧 FUNCIÓN AUXILIAR - SIMULACIÓN VERIFICACIÓN
// =============================================

async function simulateBinanceVerification(orderId: string): Promise<boolean> {
    // Simulación: 50% de probabilidad de que el pago esté confirmado
    // En producción, aquí harías una llamada real a la API de Binance
    return Math.random() > 0.5
}
