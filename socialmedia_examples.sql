-- Modificar tabla para usar JSONB en redes sociales
ALTER TABLE business 
ADD COLUMN IF NOT EXISTS socialmedia JSONB;

-- Ejemplos de inserción
UPDATE business 
SET socialmedia = '{
  "instagram": "@tuempresa",
  "facebook": "facebook.com/tuempresa", 
  "twitter": "@tuempresa",
  "linkedin": "linkedin.com/company/tuempresa"
}' 
WHERE id = 1;

-- Consultas útiles
-- Obtener todas las redes sociales de un negocio
SELECT socialmedia->>'instagram' as instagram, 
       socialmedia->>'facebook' as facebook
FROM business 
WHERE id = 1;

-- Buscar negocios con Instagram
SELECT * FROM business 
WHERE socialmedia->>'instagram' IS NOT NULL;
