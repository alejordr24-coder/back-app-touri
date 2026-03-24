import { Pool } from 'pg';
// Configuración para PostgreSQL
const pool = new Pool({
    host: process.env.DB_HOST || 'localhost',
    user: process.env.DB_USER || 'postgres',
    password: process.env.DB_PASSWORD || '123456',
    database: process.env.DB_NAME || 'postgres',
    port: parseInt(process.env.DB_PORT || '5432')
});
console.log('Conexión a la base de datos establecida');
export default pool;
//# sourceMappingURL=db.js.map