-- =============================================
-- TABLA PARA REDES SOCIALES (SOLUCIÓN RECOMENDADA)
-- =============================================

-- Tabla principal de negocios
CREATE TABLE business (
    id SERIAL PRIMARY KEY,
    user_id INTEGER REFERENCES login(id) ON DELETE CASCADE,
    business_name VARCHAR(100) NOT NULL,
    description TEXT,
    -- otras columnas...
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Tabla separada para redes sociales
CREATE TABLE business_socialmedia (
    id SERIAL PRIMARY KEY,
    business_id INTEGER REFERENCES business(id) ON DELETE CASCADE,
    platform VARCHAR(50) NOT NULL, -- 'instagram', 'facebook', 'twitter', etc.
    url VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(business_id, platform) -- Un negocio no puede tener 2 veces la misma red social
);

-- =============================================
-- EJEMPLOS DE USO
-- =============================================

-- 1. Crear un negocio
INSERT INTO business (business_name, description) 
VALUES ('Mi Restaurante', 'Comida italiana');

-- 2. Agregar PRIMERA red social
INSERT INTO business_socialmedia (business_id, platform, url) 
VALUES (1, 'instagram', '@mirestaurante');

-- 3. Agregar SEGUNDA red social (fácilmente)
INSERT INTO business_socialmedia (business_id, platform, url) 
VALUES (1, 'facebook', 'facebook.com/mirestaurante');

-- 4. Agregar TERCERA red social
INSERT INTO business_socialmedia (business_id, platform, url) 
VALUES (1, 'twitter', '@mirestaurante_mx');

-- 5. ¿Qué pasa si quieres actualizar una red social?
UPDATE business_socialmedia 
SET url = '@nuevo_instagram' 
WHERE business_id = 1 AND platform = 'instagram';

-- 6. ¿Cómo consultar todas las redes sociales de un negocio?
SELECT platform, url 
FROM business_socialmedia 
WHERE business_id = 1;

-- Resultado:
-- platform    | url
-- -----------|-------------------
-- instagram   | @mirestaurante
-- facebook    | facebook.com/mirestaurante  
-- twitter     | @mirestaurante_mx

-- 7. ¿Cómo obtener el negocio con todas sus redes sociales?
SELECT 
    b.id,
    b.business_name,
    b.description,
    COALESCE(
        json_agg(
            json_build_object('platform', bs.platform, 'url', bs.url)
        ) FILTER (WHERE bs.platform IS NOT NULL), 
        '[]'::json
    ) as socialmedia
FROM business b
LEFT JOIN business_socialmedia bs ON b.id = bs.business_id
WHERE b.id = 1
GROUP BY b.id, b.business_name, b.description;

-- Resultado en formato JSON:
-- {
--   "id": 1,
--   "business_name": "Mi Restaurante",
--   "description": "Comida italiana",
--   "socialmedia": [
--     {"platform": "instagram", "url": "@mirestaurante"},
--     {"platform": "facebook", "url": "facebook.com/mirestaurante"},
--     {"platform": "twitter", "url": "@mirestaurante_mx"}
--   ]
-- }
