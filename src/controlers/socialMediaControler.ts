import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

// ✅ AGREGAR RED SOCIAL A UN NEGOCIO
export const addSocialMedia = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id, platform, url } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!business_id || !platform || !url) {
            return res.status(400).json({ error: 'business_id, platform y url son requeridos' })
        }

        // Verificar que el negocio pertenezca al usuario
        const businessCheck = await pool.query(
            'SELECT business_id FROM business WHERE business_id = $1 AND user_id = $2',
            [business_id, userId]
        )

        if (businessCheck.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para modificar este negocio' })
        }

        // Validar plataforma
        const validPlatforms = ['instagram', 'facebook', 'twitter', 'tiktok', 'linkedin', 'youtube', 'whatsapp', 'telegram']
        if (!validPlatforms.includes(platform.toLowerCase())) {
            return res.status(400).json({ 
                error: 'Plataforma no válida', 
                validPlatforms 
            })
        }

        // Insertar red social
        const result = await pool.query(
            'INSERT INTO business_socialmedia (business_id, platform, url) VALUES ($1, $2, $3) RETURNING *',
            [business_id, platform.toLowerCase(), url]
        )

        res.status(201).json({
            message: 'Red social agregada exitosamente',
            socialMedia: result.rows[0]
        })

    } catch (error: any) {
        console.error('Error al agregar red social:', error)
        
        if (error.code === '23505') { // Violación de constraint UNIQUE
            return res.status(400).json({ error: 'Esta red social ya existe para este negocio' })
        }
        
        if (error.code === '23503') { // Violación de foreign key
            return res.status(400).json({ error: 'El negocio especificado no existe' })
        }

        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ OBTENER TODAS LAS REDES SOCIALES DE UN NEGOCIO
export const getBusinessSocialMedia = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        // Verificar que el negocio pertenezca al usuario
        const businessCheck = await pool.query(
            'SELECT business_id FROM business WHERE business_id = $1 AND user_id = $2',
            [business_id, userId]
        )

        if (businessCheck.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para ver este negocio' })
        }

        // Obtener redes sociales
        const result = await pool.query(
            'SELECT * FROM business_socialmedia WHERE business_id = $1 ORDER BY platform',
            [business_id]
        )

        res.status(200).json({
            message: 'Redes sociales obtenidas exitosamente',
            socialMedia: result.rows,
            total: result.rows.length
        })

    } catch (error) {
        console.error('Error al obtener redes sociales:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ ACTUALIZAR UNA RED SOCIAL
export const updateSocialMedia = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const { platform } = req.params
        const { url } = req.body
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!url || !platform) {
            return res.status(400).json({ error: 'La URL y platform son requeridas' })
        }

        // Verificar que el negocio pertenezca al usuario
        const businessCheck = await pool.query(
            'SELECT business_id FROM business WHERE business_id = $1 AND user_id = $2',
            [business_id, userId]
        )

        if (businessCheck.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para modificar este negocio' })
        }

        // Actualizar red social
        const result = await pool.query(
            'UPDATE business_socialmedia SET url = $1 WHERE business_id = $2 AND platform = $3 RETURNING *',
            [url, business_id, platform.toString().toLowerCase()]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Red social no encontrada' })
        }

        res.status(200).json({
            message: 'Red social actualizada exitosamente',
            socialMedia: result.rows[0]
        })

    } catch (error) {
        console.error('Error al actualizar red social:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ ELIMINAR UNA RED SOCIAL
export const deleteSocialMedia = async (req: AuthRequest, res: Response) => {
    try {
        const { business_id } = req.params
        const { platform } = req.params
        const userId = req.user?.userId

        if (!userId) {
            return res.status(401).json({ error: 'No autorizado' })
        }

        if (!platform) {
            return res.status(400).json({ error: 'Platform es requerido' })
        }

        // Verificar que el negocio pertenezca al usuario
        const businessCheck = await pool.query(
            'SELECT business_id FROM business WHERE business_id = $1 AND user_id = $2',
            [business_id, userId]
        )

        if (businessCheck.rows.length === 0) {
            return res.status(403).json({ error: 'No tienes permiso para modificar este negocio' })
        }

        // Eliminar red social
        const result = await pool.query(
            'DELETE FROM business_socialmedia WHERE business_id = $1 AND platform = $2 RETURNING *',
            [business_id, platform.toString().toLowerCase()]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Red social no encontrada' })
        }

        res.status(200).json({
            message: 'Red social eliminada exitosamente',
            deletedSocialMedia: result.rows[0]
        })

    } catch (error) {
        console.error('Error al eliminar red social:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// ✅ OBTENER REDES SOCIALES PÚBLICAS (sin autenticación)
export const getPublicSocialMedia = async (req: Request, res: Response) => {
    try {
        const { business_id } = req.params

        if (!business_id) {
            return res.status(400).json({ error: 'business_id es requerido' })
        }

        // Obtener redes sociales públicas (solo las necesarias)
        const result = await pool.query(
            'SELECT platform, url FROM business_socialmedia WHERE business_id = $1 ORDER BY platform',
            [business_id]
        )

        res.status(200).json({
            message: 'Redes sociales obtenidas exitosamente',
            socialMedia: result.rows,
            total: result.rows.length
        })

    } catch (error) {
        console.error('Error al obtener redes sociales públicas:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
