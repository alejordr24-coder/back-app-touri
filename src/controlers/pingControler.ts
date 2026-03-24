import pool from '../dataBase/db.js'
import type { Request, Response } from 'express'

export const  ping= async (req: Request,res: Response)=>{
    try {
        const {username,password,role} = req.body;
        const result = await pool.query('INSERT INTO login(username, password, role) VALUES($1,$2,$3)',[username,password,role])
        res.status(201).json({message: 'Usuario creado exitosamente', data: result});
    } catch (error) {
        console.error('Error al insertar usuario:', error);
        res.status(500).json({error: 'Error interno del servidor al crear usuario'});
    }
}

export const  business= async (req: Request,res: Response)=>{
    try {
        const { 
            business_id, 
            company_name, 
            description, 
            address, 
            phone, 
            category, 
            website, 
            social_media 
        } = req.body;
        
        // Insertar negocio principal
        const result = await pool.query(`
            INSERT INTO business(
                business_id, 
                business_name, 
                description, 
                address, 
                phone, 
                category, 
                website, 
                created_at
            ) VALUES($1,$2,$3,$4,$5,$6,$7,CURRENT_TIMESTAMP) 
            RETURNING *
        `, [
            business_id, 
            company_name, 
            description, 
            address, 
            phone, 
            category, 
            website
        ]);
        
        const businessData = result.rows[0];
        
        // Si hay redes sociales, insertarlas en la tabla separada
        if (social_media && Array.isArray(social_media)) {
            for (const social of social_media) {
                await pool.query(`
                    INSERT INTO business_socialmedia(
                        business_id, 
                        platform, 
                        url, 
                        created_at
                    ) VALUES($1,$2,$3,CURRENT_TIMESTAMP)
                `, [
                    businessData.id, 
                    social.platform, 
                    social.url
                ]);
            }
        }
        
        res.status(201).json({
            message: 'Negocio creado exitosamente', 
            data: businessData,
            social_media: social_media || []
        });
    } catch (error) {
        console.error('Error al insertar negocio:', error);
        res.status(500).json({error: 'Error interno del servidor al crear negocio'});
    }
}