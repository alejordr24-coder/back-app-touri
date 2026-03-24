import type { Request, Response } from 'express'
import jwt from 'jsonwebtoken'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

const JWT_SECRET = process.env.JWT_SECRET || 'tu_secreto_por_defecto'

export const requireRole = (requiredRole: string) => {
    return (req: AuthRequest, res: Response, next: Function) => {
        try {
            const authHeader = req.headers.authorization
            
            if (!authHeader || !authHeader.includes('Bearer ')) {
                return res.status(401).json({ error: 'Token no proporcionado o formato inválido' })
            }

            const token = authHeader.replace('Bearer ', '')
            const decoded = jwt.verify(token, JWT_SECRET!) as any
            
            if (decoded.role !== requiredRole) {
                return res.status(403).json({ 
                    error: 'Acceso denegado. Se requiere rol: ' + requiredRole 
                })
            }

            req.user = decoded
            next()
        } catch (error) {
            console.error('Error al verificar rol:', error)
            res.status(401).json({ error: 'Token inválido o expirado' })
        }
    }
}

export const requireBusiness = requireRole('business')
export const requireClient = requireRole('cliente')
