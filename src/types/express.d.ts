import { Request } from 'express'

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string | number  // Compatible con UUID y number
        username: string
        role?: string
        email?: string
      }
    }
  }
}

export {}
