import jwt from 'jsonwebtoken';
const JWT_SECRET = process.env.JWT_SECRET || 'tu_secreto_por_defecto';
export const requireAdmin = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.includes('Bearer ')) {
            return res.status(401).json({ error: 'Token no proporcionado o formato inválido' });
        }
        const token = authHeader.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Token no proporcionado' });
        }
        const decoded = jwt.verify(token, JWT_SECRET);
        if (!decoded.userId || !decoded.role) {
            return res.status(401).json({ error: 'Token inválido: falta información del usuario' });
        }
        // Verificar que el usuario sea admin
        if (decoded.role !== 'admin') {
            return res.status(403).json({
                error: 'Acceso denegado: se requiere rol de administrador',
                currentRole: decoded.role
            });
        }
        // Agregar información del usuario a la request
        req.user = {
            userId: decoded.userId,
            username: decoded.username,
            role: decoded.role
        };
        next();
    }
    catch (error) {
        console.error('Error en middleware requireAdmin:', error);
        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Token inválido o expirado' });
        }
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token expirado' });
        }
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};
// Middleware para verificar si es admin o el mismo usuario
export const requireAdminOrSelf = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;
        if (!authHeader || !authHeader.includes('Bearer ')) {
            return res.status(401).json({ error: 'Token no proporcionado o formato inválido' });
        }
        const token = authHeader.split(' ')[1];
        if (!token) {
            return res.status(401).json({ error: 'Token no proporcionado' });
        }
        const decoded = jwt.verify(token, JWT_SECRET);
        if (!decoded.userId || !decoded.role) {
            return res.status(401).json({ error: 'Token inválido: falta información del usuario' });
        }
        // Permitir si es admin o si es el mismo usuario
        const targetUserId = req.params.user_id || req.params.id;
        if (decoded.role !== 'admin' && decoded.userId !== targetUserId) {
            return res.status(403).json({
                error: 'Acceso denegado: se requiere rol de administrador o ser el mismo usuario',
                currentRole: decoded.role
            });
        }
        // Agregar información del usuario a la request
        req.user = {
            userId: decoded.userId,
            username: decoded.username,
            role: decoded.role
        };
        next();
    }
    catch (error) {
        console.error('Error en middleware requireAdminOrSelf:', error);
        if (error instanceof jwt.JsonWebTokenError) {
            return res.status(401).json({ error: 'Token inválido o expirado' });
        }
        if (error instanceof jwt.TokenExpiredError) {
            return res.status(401).json({ error: 'Token expirado' });
        }
        res.status(500).json({ error: 'Error interno del servidor' });
    }
};
//# sourceMappingURL=adminMiddleware.js.map