-- =============================================
-- TABLA DE REDES SOCIALES PARA PGADMIN
-- =============================================

-- Crear tabla para redes sociales de negocios
CREATE TABLE business_socialmedia (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL,
    platform VARCHAR(50) NOT NULL,
    url VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_business FOREIGN KEY(business_id) REFERENCES business(id) ON DELETE CASCADE,
    CONSTRAINT unique_business_platform UNIQUE(business_id, platform)
);

-- Comentario para la tabla (opcional)
COMMENT ON TABLE business_socialmedia IS 'Almacena las redes sociales de cada negocio';
COMMENT ON COLUMN business_socialmedia.platform IS 'Nombre de la red social: instagram, facebook, twitter, tiktok, linkedin, etc.';
COMMENT ON COLUMN business_socialmedia.url IS 'URL o usuario de la red social';

-- =============================================
-- EJEMPLOS PARA PROBAR EN PGADMIN
-- =============================================

-- Insertar redes sociales de ejemplo (después de tener negocios creados)
-- INSERT INTO business_socialmedia (business_id, platform, url) VALUES
-- (1, 'instagram', '@mi_empresa'),
-- (1, 'facebook', 'facebook.com/mi_empresa'),
-- (1, 'twitter', '@mi_empresa_tw'),
-- (2, 'instagram', '@otra_empresa'),
-- (2, 'tiktok', '@otra_empresa_tiktok');

-- =============================================
-- CONSULTAS ÚTILES PARA PGADMIN
-- =============================================

-- Ver todas las redes sociales
-- SELECT * FROM business_socialmedia;

-- Ver redes sociales de un negocio específico
-- SELECT * FROM business_socialmedia WHERE business_id = 1;

-- Ver negocio con sus redes sociales (JOIN)
-- SELECT 
--     b.business_name,
--     bs.platform,
--     bs.url
-- FROM business b
-- JOIN business_socialmedia bs ON b.id = bs.business_id
-- WHERE b.id = 1;

-- Contar cuántas redes sociales tiene cada negocio
-- SELECT 
--     b.business_name,
--     COUNT(bs.id) as total_social_media
-- FROM business b
-- LEFT JOIN business_socialmedia bs ON b.id = bs.business_id
-- GROUP BY b.id, b.business_name
-- ORDER BY total_social_media DESC;
