-- =============================================
-- TABLA DE REDES SOCIALES (MODIFICADA PARA TU ESTRUCTURA)
-- =============================================

CREATE TABLE business_socialmedia (
    id SERIAL PRIMARY KEY,
    business_id INTEGER NOT NULL,
    platform VARCHAR(50) NOT NULL,
    url VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_business FOREIGN KEY(business_id) REFERENCES business(business_id) ON DELETE CASCADE,
    CONSTRAINT unique_business_platform UNIQUE(business_id, platform)
);

-- Comentarios opcionales
COMMENT ON TABLE business_socialmedia IS 'Almacena las redes sociales de cada negocio';
COMMENT ON COLUMN business_socialmedia.business_id IS 'Referencia al business_id de la tabla business';
COMMENT ON COLUMN business_socialmedia.platform IS 'Nombre de la red social: instagram, facebook, twitter, tiktok, linkedin, etc.';
COMMENT ON COLUMN business_socialmedia.url IS 'URL o usuario de la red social';

-- =============================================
-- EJEMPLOS DE INSERCIÓN
-- =============================================

-- Insertar redes sociales (reemplaza 1 con el business_id real)
INSERT INTO business_socialmedia (business_id, platform, url) VALUES
(1, 'instagram', '@mi_empresa'),
(1, 'facebook', 'facebook.com/mi_empresa'),
(1, 'twitter', '@mi_empresa_tw');

-- =============================================
-- CONSULTAS ÚTILES
-- =============================================

-- Ver todas las redes sociales
SELECT * FROM business_socialmedia;

-- Ver redes sociales de un negocio específico
SELECT * FROM business_socialmedia WHERE business_id = 1;

-- Ver negocio con sus redes sociales
SELECT 
    b.business_name,
    bs.platform,
    bs.url,
    bs.created_at
FROM business b
JOIN business_socialmedia bs ON b.business_id = bs.business_id
WHERE b.business_id = 1;
