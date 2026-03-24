import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'

interface AuthRequest extends Request {
    user?: {
        userId: string | number
        username: string
        role?: string
    }
}

const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID || 'tu_google_client_id'
const GOOGLE_CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || 'tu_google_client_secret'
const JWT_SECRET = process.env.JWT_SECRET || 'tu_secreto_por_defecto'

// 🔐 URL de Google OAuth
const getGoogleAuthURL = () => {
    const rootUrl = 'https://accounts.google.com/o/oauth2/v2/auth'
    const options = {
        redirect_uri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback',
        client_id: GOOGLE_CLIENT_ID,
        access_type: 'offline',
        response_type: 'code',
        scope: 'openid email profile',
        prompt: 'consent'
    }
    
    const queryString = new URLSearchParams(options).toString()
    return `${rootUrl}?${queryString}`
}

// 🚀 Iniciar login con Google
export const googleLogin = async (req: Request, res: Response) => {
    try {
        const authUrl = getGoogleAuthURL()
        
        res.json({
            message: 'URL de autenticación de Google',
            authUrl
        })
    } catch (error) {
        console.error('Error al generar URL de Google:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}

// 🔄 Callback de Google (recibe el code)
export const googleCallback = async (req: Request, res: Response) => {
    try {
        const { code, error } = req.query

        if (error) {
            return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3001'}?error=access_denied`)
        }

        if (!code) {
            return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3001'}?error=invalid_request`)
        }

        // Intercambiar code por tokens de acceso
        const tokenResponse = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/x-www-form-urlencoded',
            },
            body: new URLSearchParams({
                code: code as string,
                client_id: GOOGLE_CLIENT_ID,
                client_secret: GOOGLE_CLIENT_SECRET,
                redirect_uri: process.env.GOOGLE_REDIRECT_URI || 'http://localhost:3000/auth/google/callback',
                grant_type: 'authorization_code',
            }),
        })

        const tokenData = await tokenResponse.json()
        
        if (!tokenData.access_token) {
            return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3001'}?error=token_exchange_failed`)
        }

        // Obtener perfil del usuario
        const userResponse = await fetch('https://www.googleapis.com/oauth2/v2/userinfo', {
            headers: {
                'Authorization': `Bearer ${tokenData.access_token}`,
            },
        })

        const userData = await userResponse.json()

        if (!userData.email) {
            return res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3001'}?error=no_email`)
        }

        // Buscar si el usuario ya existe por email
        const existingUser = await pool.query(
            'SELECT * FROM login WHERE email = $1',
            [userData.email]
        )

        let user
        if (existingUser.rows.length > 0) {
            // Usuario ya existe - verificar si ya tiene google_id
            user = existingUser.rows[0]
            
            if (user.google_id) {
                // Ya tiene Google ID - actualizar datos
                await pool.query(
                    'UPDATE login SET avatar_url = $1, company_name = $2 WHERE id = $3',
                    [userData.picture, userData.name || userData.email, user.id]
                )
            } else {
                // Primer login con Google - añadir google_id
                await pool.query(
                    'UPDATE login SET google_id = $1, avatar_url = $2 WHERE id = $3',
                    [userData.id, userData.picture, user.id]
                )
            }
        } else {
            // Nuevo usuario - crear cuenta con Google
            const hashedPassword = await bcrypt.hash(Math.random().toString(36), 10)
            
            const result = await pool.query(
                `INSERT INTO login (username, email, password, role, google_id, avatar_url, company_name) 
                 VALUES($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
                [
                    userData.email.split('@')[0] + '_google', // username temporal
                    userData.email,
                    hashedPassword,
                    'cliente', // rol por defecto
                    userData.id,
                    userData.picture,
                    userData.name || userData.email
                ]
            )
            
            user = result.rows[0]
        }

        // Generar JWT propio
        const token = jwt.sign(
            { 
                userId: user.id, 
                username: user.username, 
                role: user.role,
                email: user.email 
            },
            JWT_SECRET!,
            { expiresIn: '24h' }
        )

        // Redirigir al frontend con el token
        const redirectUrl = `${process.env.FRONTEND_URL || 'http://localhost:3001'}?token=${token}&user=${encodeURIComponent(JSON.stringify({
            id: user.id,
            username: user.username,
            role: user.role,
            email: user.email,
            avatar: user.avatar_url
        }))}`

        res.redirect(redirectUrl)
    } catch (error) {
        console.error('Error en callback de Google:', error)
        res.redirect(`${process.env.FRONTEND_URL || 'http://localhost:3001'}?error=server_error`)
    }
}

// 🎉 Éxito - para manejar la redirección final
export const googleSuccess = async (req: Request, res: Response) => {
    try {
        const { token, user } = req.query

        if (!token || !user) {
            return res.status(400).json({ error: 'Faltan token o datos de usuario' })
        }

        res.json({
            message: 'Login con Google exitoso',
            token,
            user: typeof user === 'string' ? JSON.parse(user) : user
        })
    } catch (error) {
        console.error('Error al procesar éxito de Google:', error)
        res.status(500).json({ error: 'Error interno del servidor' })
    }
}
