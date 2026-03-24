import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'
import jwt from 'jsonwebtoken'
import bcrypt from 'bcryptjs'

const JWT_SECRET = process.env.JWT_SECRET || 'tu_secreto_por_defecto'

export const register = async (req: Request, res: Response) => {
    try {
        const { username, password, role, email } = req.body

        if (!username || !password || !role) {
            return res.status(400).json({ error: 'Usuario, contraseña y rol son requeridos' })
        }

        if (!['cliente', 'business'].includes(role)) {
            return res.status(400).json({ error: 'Rol inválido. Debe ser cliente o business' })
        }

        // Si se proporciona email, verificar que no exista
        if (email) {
            const emailExists = await pool.query('SELECT * FROM login WHERE email = $1', [email])
            if (emailExists.rows.length > 0) {
                return res.status(400).json({ error: 'El email ya está registrado' })
            }
        }

        // Verificar que username no exista
        const userExists = await pool.query('SELECT * FROM login WHERE username = $1', [username])
        if (userExists.rows.length > 0) {
            return res.status(400).json({ error: 'El usuario ya existe' })
        }

        const hashedPassword = await bcrypt.hash(password, 10)

        const result = await pool.query(
            'INSERT INTO login(username, password, role, email) VALUES($1, $2, $3, $4) RETURNING id, username, role, email',
            [username, hashedPassword, role, email]
        )

        res.status(201).json({
            message: 'Usuario registrado exitosamente',
            user: result.rows[0]
        })
    } catch (error) {
        console.error('Error al registrar usuario:', error)
        res.status(500).json({ error: 'Error interno del servidor al registrar usuario' })
    }
}

export const login = async (req: Request, res: Response) => {
    try {
        const { username, password } = req.body

        if (!username || !password) {
            return res.status(400).json({ error: 'Usuario y contraseña son requeridos' })
        }

        // Permitir login con username o email
        let result
        if (username.includes('@')) {
            // Login con email
            result = await pool.query('SELECT * FROM login WHERE email = $1', [username])
        } else {
            // Login con username tradicional
            result = await pool.query('SELECT * FROM login WHERE username = $1', [username])
        }
        
        if (result.rows.length === 0) {
            return res.status(401).json({ error: 'Credenciales inválidas' })
        }

        const user = result.rows[0]
        const isValidPassword = await bcrypt.compare(password, user.password)

        if (!isValidPassword) {
            return res.status(401).json({ error: 'Credenciales inválidas' })
        }

        const token = jwt.sign(
            { userId: user.id, username: user.username, role: user.role },
            JWT_SECRET!,
            { expiresIn: '24h' }
        )

        res.json({
            message: 'Login exitoso',
            token,
            user: { id: user.id, username: user.username, role: user.role, email: user.email }
        })
    } catch (error) {
        console.error('Error al hacer login:', error)
        res.status(500).json({ error: 'Error interno del servidor al hacer login' })
    }
}

export const verifyToken = (req: Request, res: Response, next: Function) => {
    try {
        const authHeader = req.headers.authorization
        
        if (!authHeader || !authHeader.includes('Bearer ')) {
            return res.status(401).json({ error: 'Token no proporcionado o formato inválido' })
        }

        const token = authHeader.replace('Bearer ', '')
        const decoded = jwt.verify(token, JWT_SECRET!) as any
        req.user = decoded
        next()
    } catch (error) {
        console.error('Error al verificar token:', error)
        res.status(401).json({ error: 'Token inválido o expirado' })
    }
}

export const getProfile = async (req: Request, res: Response) => {
    try {
        const userId = req.user?.userId
        
        if (!userId) {
            return res.status(400).json({ error: 'ID de usuario no encontrado en token' })
        }
        
        const result = await pool.query(
            'SELECT id, username, role, email FROM login WHERE id = $1',
            [userId]
        )

        if (result.rows.length === 0) {
            return res.status(404).json({ error: 'Usuario no encontrado' })
        }

        res.json({
            message: 'Perfil obtenido exitosamente',
            user: result.rows[0]
        })
    } catch (error) {
        console.error('Error al obtener perfil:', error)
        res.status(500).json({ error: 'Error interno del servidor al obtener perfil' })
    }
}
