import Joi from 'joi'
import type { Request, Response } from 'express'

// 📋 Esquemas de validación con JOI

// Validación para registro de usuario
export const registerSchema = Joi.object({
    username: Joi.string()
        .alphanum()
        .min(3)
        .max(30)
        .required()
        .messages({
            'string.alphanum': 'El usuario solo puede contener letras y números',
            'string.min': 'El usuario debe tener al menos 3 caracteres',
            'string.max': 'El usuario no puede exceder 30 caracteres',
            'any.required': 'El usuario es requerido'
        }),
    password: Joi.string()
        .min(6)
        .max(100)
        .pattern(new RegExp('^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])'))
        .required()
        .messages({
            'string.min': 'La contraseña debe tener al menos 6 caracteres',
            'string.max': 'La contraseña no puede exceder 100 caracteres',
            'string.pattern.base': 'La contraseña debe contener mayúsculas, minúsculas y números',
            'any.required': 'La contraseña es requerida'
        }),
    role: Joi.string()
        .valid('cliente', 'business')
        .required()
        .messages({
            'any.only': 'El rol debe ser cliente o business',
            'any.required': 'El rol es requerido'
        }),
    email: Joi.string()
        .email()
        .optional()
        .allow('')
        .messages({
            'string.email': 'El email debe ser válido'
        })
})

// Validación para login
export const loginSchema = Joi.object({
    username: Joi.string()
        .required()
        .messages({
            'any.required': 'El usuario o email es requerido'
        }),
    password: Joi.string().required().messages({
        'any.required': 'La contraseña es requerida'
    })
})

// Validación para servicios
export const serviceSchema = Joi.object({
    title: Joi.string()
        .min(3)
        .max(255)
        .required()
        .messages({
            'string.min': 'El título debe tener al menos 3 caracteres',
            'string.max': 'El título no puede exceder 255 caracteres',
            'any.required': 'El título es requerido'
        }),
    description: Joi.string()
        .max(1000)
        .optional()
        .allow('')
        .messages({
            'string.max': 'La descripción no puede exceder 1000 caracteres'
        }),
    price: Joi.number()
        .min(0)
        .max(99999.99)
        .precision(2)
        .required()
        .messages({
            'number.min': 'El precio debe ser mayor o igual a 0',
            'number.max': 'El precio no puede exceder 99999.99',
            'number.base': 'El precio debe ser un número',
            'any.required': 'El precio es requerido'
        }),
    category: Joi.string()
        .valid('aventura', 'playa', 'cultural', 'gastronomia', 'hospedaje', 'transporte', 'otros')
        .required()
        .messages({
            'any.only': 'La categoría debe ser: aventura, playa, cultural, gastronomia, hospedaje, transporte u otros',
            'any.required': 'La categoría es requerida'
        })
})

// Validación para reseñas
export const reviewSchema = Joi.object({
    service_id: Joi.number()
        .integer()
        .positive()
        .required()
        .messages({
            'number.base': 'El ID del servicio debe ser un número',
            'any.required': 'El ID del servicio es requerido'
        }),
    rating: Joi.number()
        .integer()
        .min(1)
        .max(5)
        .required()
        .messages({
            'number.min': 'La calificación debe estar entre 1 y 5',
            'number.max': 'La calificación debe estar entre 1 y 5',
            'any.required': 'La calificación es requerida'
        }),
    comment: Joi.string()
        .max(500)
        .optional()
        .allow('')
        .messages({
            'string.max': 'El comentario no puede exceder 500 caracteres'
        })
})

// Validación para reservas
export const reservationSchema = Joi.object({
    service_id: Joi.number()
        .integer()
        .positive()
        .required()
        .messages({
            'number.base': 'El ID del servicio debe ser un número',
            'any.required': 'El ID del servicio es requerido'
        }),
    reservation_date: Joi.date()
        .iso()
        .min('now')
        .required()
        .messages({
            'date.min': 'La fecha de reserva no puede ser anterior a hoy',
            'any.required': 'La fecha de reserva es requerida'
        })
})

// Validación para actualización de reservas
export const reservationUpdateSchema = Joi.object({
    status: Joi.string()
        .valid('pending', 'confirmed', 'cancelled', 'completed')
        .required()
        .messages({
            'any.only': 'El estado debe ser: pending, confirmed, cancelled o completed',
            'any.required': 'El estado es requerido'
        })
})

// 🛡️ Middleware de validación genérico
export const validate = (schema: Joi.ObjectSchema) => {
    return (req: Request, res: Response, next: Function) => {
        const { error } = schema.validate(req.body)
        
        if (error) {
            return res.status(400).json({
                error: 'Datos inválidos',
                details: error.details.map(detail => ({
                    campo: detail.path.join('.'),
                    mensaje: detail.message
                }))
            })
        }
        
        next()
    }
}

// 🛡️ Middleware para validación de parámetros URL
export const validateParams = (schema: Joi.ObjectSchema) => {
    return (req: Request, res: Response, next: Function) => {
        const { error } = schema.validate(req.params)
        
        if (error) {
            return res.status(400).json({
                error: 'Parámetros inválidos',
                details: error.details.map(detail => ({
                    campo: detail.path.join('.'),
                    mensaje: detail.message
                }))
            })
        }
        
        next()
    }
}
