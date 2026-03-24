import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import { validate, serviceSchema } from '../middleware/validationMiddleware.js'

// ✅ CREAR SERVICIO (solo empresas)
export const createService = async (req: Request, res: Response) => {
    try {
        const { title, description, price, category } = req.body
        const businessId = req.user?.userId

        if (!businessId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!title || !price || !category) {
            return res.status(400).json({ error: 'Título, precio y categoría son requeridos' })
        }

        const result = await pool.query(
            'INSERT INTO services (business_id, title, description, price, category) VALUES($1, $2, $3, $4, $5) RETURNING *',
            [businessId, title, description, price, category]
        )

        res.status(201).json({
            message: 'Servicio creado exitosamente',
            service: result.rows[0]
        })
    } catch (error) {
        console.error('Error al crear servicio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER SERVICIOS DE MI EMPRESA (solo empresas)
export const getMyServices = async (req: Request, res: Response) => {
    try {
        const businessId = req.user?.userId

        if (!businessId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        const result = await pool.query(
            'SELECT * FROM services WHERE business_id = $1 ORDER BY created_at DESC',
            [businessId]
        )

        res.json({
            message: 'Servicios obtenidos exitosamente',
            services: result.rows
        })
    } catch (error) {
        console.error('Error al obtener servicios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ EDITAR SERVICIO (solo empresas - solo sus servicios)
export const updateService = async (req: Request, res: Response) => {
    try {
        const { id } = req.params
        const { title, description, price, category } = req.body
        const businessId = req.user?.userId

        if (!businessId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el servicio pertenezca a esta empresa
        const serviceCheck = await pool.query(
            'SELECT * FROM services WHERE id = $1 AND business_id = $2',
            [id, businessId]
        )

        if (serviceCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Servicio no encontrado o no pertenece a tu empresa' })
        }

        const result = await pool.query(
            'UPDATE services SET title = $1, description = $2, price = $3, category = $4 WHERE id = $5 RETURNING *',
            [title, description, price, category, id]
        )

        res.json({
            message: 'Servicio actualizado exitosamente',
            service: result.rows[0]
        })
    } catch (error) {
        console.error('Error al actualizar servicio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ ELIMINAR SERVICIO (solo empresas - solo sus servicios)
export const deleteService = async (req: Request, res: Response) => {
    try {
        const { id } = req.params
        const businessId = req.user?.userId

        if (!businessId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el servicio pertenezca a esta empresa
        const serviceCheck = await pool.query(
            'SELECT * FROM services WHERE id = $1 AND business_id = $2',
            [id, businessId]
        )

        if (serviceCheck.rows.length === 0) {
            return res.status(404).json({ error: 'Servicio no encontrado o no pertenece a tu empresa' })
        }

        await pool.query('DELETE FROM services WHERE id = $1', [id])

        res.json({
            message: 'Servicio eliminado exitosamente'
        })
    } catch (error) {
        console.error('Error al eliminar servicio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER TODOS LOS SERVICIOS (para clientes y todos)
export const getAllServices = async (req: Request, res: Response) => {
    try {
        const result = await pool.query(`
            SELECT s.*, l.username as business_name, l.company_name 
            FROM services s 
            JOIN login l ON s.business_id = l.id 
            WHERE l.role = 'business'
            ORDER BY s.created_at DESC
        `)

        res.json({
            message: 'Servicios obtenidos exitosamente',
            services: result.rows
        })
    } catch (error) {
        console.error('Error al obtener todos los servicios:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ VER DETALLE DE UN SERVICIO (para clientes)
export const getServiceById = async (req: Request, res: Response) => {
    try {
        const { id } = req.params

        const result = await pool.query(`
            SELECT s.*, l.username as business_name, l.company_name, l.phone, l.address
            FROM services s 
            JOIN login l ON s.business_id = l.id 
            WHERE s.id = $1 AND l.role = 'business'
        `, [id])

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Servicio no encontrado' })
        }

        res.json({
            message: 'Servicio obtenido exitosamente',
            service: result.rows[0]
        })
    } catch (error) {
        console.error('Error al obtener servicio:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
