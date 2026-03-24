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
// 📊 PANEL DE ADMINISTRACIÓN - ESTADÍSTICAS
// =============================================

export const getAdminDashboard = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // 1. Estadísticas generales
        const generalStats = await pool.query(`
            SELECT 
                COUNT(DISTINCT b.id) as total_businesses,
                COUNT(DISTINCT CASE WHEN b.subscription_status = 'active' THEN b.id END) as active_subscriptions,
                COUNT(DISTINCT CASE WHEN b.status = 'verified' THEN b.id END) as verified_businesses,
                COUNT(DISTINCT CASE WHEN b.created_at >= CURRENT_DATE THEN b.id END) as new_businesses_today,
                COALESCE(SUM(CASE WHEN s.payment_status = 'completed' THEN s.amount END), 0) as total_revenue,
                COALESCE(SUM(CASE WHEN s.payment_status = 'completed' AND s.created_at >= CURRENT_DATE THEN s.amount END), 0) as revenue_today
            FROM business b
            LEFT JOIN subscriptions s ON b.id = s.business_id
        `)

        // 2. Recaudación por mes (últimos 6 meses)
        const monthlyRevenue = await pool.query(`
            SELECT 
                TO_CHAR(start_date, 'YYYY-MM') as month,
                COUNT(*) as subscriptions_count,
                COALESCE(SUM(amount), 0) as revenue
            FROM subscriptions 
            WHERE payment_status = 'completed' 
            AND start_date >= CURRENT_DATE - INTERVAL '6 months'
            GROUP BY TO_CHAR(start_date, 'YYYY-MM')
            ORDER BY month DESC
        `)

        // 3. Top 5 negocios con más recaudación
        const topBusinesses = await pool.query(`
            SELECT 
                b.business_name,
                b.category,
                COUNT(s.id) as total_subscriptions,
                COALESCE(SUM(s.amount), 0) as total_revenue,
                b.subscription_status,
                b.created_at
            FROM business b
            LEFT JOIN subscriptions s ON b.id = s.business_id
            WHERE s.payment_status = 'completed'
            GROUP BY b.id, b.business_name, b.category, b.subscription_status, b.created_at
            ORDER BY total_revenue DESC
            LIMIT 5
        `)

        // 4. Negocios por categoría
        const businessesByCategory = await pool.query(`
            SELECT 
                category,
                COUNT(*) as total_businesses,
                COUNT(CASE WHEN subscription_status = 'active' THEN 1 END) as active_subscriptions,
                COUNT(CASE WHEN status = 'verified' THEN 1 END) as verified_businesses
            FROM business
            GROUP BY category
            ORDER BY total_businesses DESC
        `)

        // 5. Métodos de pago más usados
        const paymentMethods = await pool.query(`
            SELECT 
                payment_method,
                COUNT(*) as usage_count,
                COALESCE(SUM(amount), 0) as total_amount
            FROM subscriptions 
            WHERE payment_status = 'completed'
            GROUP BY payment_method
            ORDER BY usage_count DESC
        `)

        // 6. Suscripciones por estado
        const subscriptionStatus = await pool.query(`
            SELECT 
                subscription_status,
                COUNT(*) as count,
                ROUND(COUNT(*) * 100.0 / SUM(COUNT(*)) OVER(), 2) as percentage
            FROM business
            GROUP BY subscription_status
            ORDER BY count DESC
        `)

        res.status(200).json({
            message: 'Dashboard obtenido exitosamente',
            dashboard: {
                general_stats: generalStats.rows[0],
                monthly_revenue: monthlyRevenue.rows,
                top_businesses: topBusinesses.rows,
                businesses_by_category: businessesByCategory.rows,
                payment_methods: paymentMethods.rows,
                subscription_status: subscriptionStatus.rows,
                last_updated: new Date()
            }
        })

    } catch (error) {
        console.error('Error al obtener dashboard:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 💰 OBTENER DETALLES DE RECAUDACIÓN
// =============================================

export const getRevenueDetails = async (req: AuthRequest, res: Response) => {
    try {
        const { period = 'month', business_id } = req.query
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        let dateFilter = ''
        switch (period) {
            case 'week':
                dateFilter = "AND s.created_at >= CURRENT_DATE - INTERVAL '1 week'"
                break
            case 'month':
                dateFilter = "AND s.created_at >= CURRENT_DATE - INTERVAL '1 month'"
                break
            case 'year':
                dateFilter = "AND s.created_at >= CURRENT_DATE - INTERVAL '1 year'"
                break
            default:
                dateFilter = ''
        }

        let businessFilter = ''
        if (business_id) {
            businessFilter = `AND b.id = ${business_id}`
        }

        const revenueDetails = await pool.query(`
            SELECT 
                s.id,
                s.amount,
                s.payment_method,
                s.payment_status,
                s.subscription_type,
                s.start_date,
                s.end_date,
                s.transaction_id,
                s.created_at,
                b.business_name,
                b.category,
                l.username as business_owner
            FROM subscriptions s
            JOIN business b ON s.business_id = b.id
            JOIN login l ON b.user_id = l.id
            WHERE s.payment_status = 'completed'
            ${dateFilter}
            ${businessFilter}
            ORDER BY s.created_at DESC
        `)

        res.status(200).json({
            message: 'Detalles de recaudación obtenidos',
            revenue_details: revenueDetails.rows,
            period,
            total_count: revenueDetails.rows.length
        })

    } catch (error) {
        console.error('Error al obtener detalles de recaudación:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📈 OBTENER ESTADÍSTICAS DE NEGOCIOS
// =============================================

export const getBusinessStats = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const businessStats = await pool.query(`
            SELECT 
                COUNT(*) as total_businesses,
                COUNT(CASE WHEN status = 'verified' THEN 1 END) as verified_businesses,
                COUNT(CASE WHEN status = 'pending' THEN 1 END) as pending_businesses,
                COUNT(CASE WHEN status = 'rejected' THEN 1 END) as rejected_businesses,
                COUNT(CASE WHEN subscription_status = 'active' THEN 1 END) as active_subscriptions,
                COUNT(CASE WHEN subscription_status = 'inactive' THEN 1 END) as inactive_subscriptions,
                COUNT(CASE WHEN subscription_status = 'expired' THEN 1 END) as expired_subscriptions,
                COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '7 days' THEN 1 END) as new_this_week,
                COUNT(CASE WHEN created_at >= CURRENT_DATE - INTERVAL '30 days' THEN 1 END) as new_this_month
            FROM business
        `)

        res.status(200).json({
            message: 'Estadísticas de negocios obtenidas',
            stats: businessStats.rows[0]
        })

    } catch (error) {
        console.error('Error al obtener estadísticas de negocios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// =============================================
// 📊 ACTUALIZAR ESTADÍSTICAS DEL DASHBOARD
// =============================================

export const updateDashboardStats = async (req: AuthRequest, res: Response) => {
    try {
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const today = new Date().toISOString().split('T')[0]

        // Calcular estadísticas del día
        const todayStats = await pool.query(`
            SELECT 
                COUNT(DISTINCT b.id) as total_businesses,
                COUNT(DISTINCT CASE WHEN b.subscription_status = 'active' THEN b.id END) as active_subscriptions,
                COALESCE(SUM(CASE WHEN s.payment_status = 'completed' AND s.created_at >= CURRENT_DATE THEN s.amount END), 0) as revenue_today,
                COUNT(DISTINCT CASE WHEN b.created_at >= CURRENT_DATE THEN b.id END) as new_businesses_today
            FROM business b
            LEFT JOIN subscriptions s ON b.id = s.business_id
        `)

        const stats = todayStats.rows[0]

        // Actualizar o insertar estadísticas del día
        await pool.query(`
            INSERT INTO admin_dashboard_stats (
                stat_date, 
                total_businesses, 
                active_subscriptions, 
                total_revenue,
                new_businesses_today,
                revenue_today
            ) VALUES ($1, $2, $3, $4, $5, $6)
            ON CONFLICT (stat_date) 
            DO UPDATE SET
                total_businesses = EXCLUDED.total_businesses,
                active_subscriptions = EXCLUDED.active_subscriptions,
                total_revenue = EXCLUDED.total_revenue,
                new_businesses_today = EXCLUDED.new_businesses_today,
                revenue_today = EXCLUDED.revenue_today,
                updated_at = CURRENT_TIMESTAMP
        `, [
            today,
            stats.total_businesses,
            stats.active_subscriptions,
            stats.revenue_today,
            stats.new_businesses_today,
            stats.revenue_today
        ])

        res.status(200).json({
            message: 'Estadísticas actualizadas exitosamente',
            stats: stats,
            date: today
        })

    } catch (error) {
        console.error('Error al actualizar estadísticas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
