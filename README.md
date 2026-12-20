# Restaurantes

Herramienta en español para consultar restaurantes y sus reseñas. La pantalla principal consulta Supabase y permite filtrar por estado y tipo de comida.

## Requisitos

- Windows de 64 bits.
- Conexión a Internet la primera vez para descargar Node.js LTS y las dependencias.

Node.js LTS y npm se instalan de forma portable en `.tools\node`, dentro de este proyecto. No se modifica la instalación global de Node.js.

## Configurar Supabase

Copia `.env.example` como `.env` y completa las credenciales del proyecto:

```env
VITE_SUPABASE_URL=https://tu-proyecto.supabase.co
VITE_SUPABASE_ANON_KEY=tu-clave-anon
```

Ejecuta [`supabase/schema.sql`](./supabase/schema.sql) y [`supabase/storage.sql`](./supabase/storage.sql) en el editor SQL de Supabase. El esquema crea `restaurantes` (`id`, `nombre`, `tipo_comida`, `direccion`, `imagen_path`, `estado`, `fecha_visita`) y `resenas` (`id`, `restaurante_id`, `autor`, `calificacion`, `precio_aproximado`, `volveria`, `platillo_favorito`, `comentario`, `imagen_path`, `created_at`). Las imágenes de restaurantes y reseñas son opcionales; se cargan en el bucket privado `restaurant-images` y se guardan sus rutas en `imagen_path`. Las imágenes deben ser JPG, PNG, WebP o GIF y pesar hasta 5 MB. Las URL firmadas duran 24 horas. `precio_aproximado` es numérico y `volveria` booleano. El primer envío de reseña cambia el estado del restaurante a `visitado` y registra la fecha local. El autor se recuerda en el almacenamiento local del navegador. Las credenciales y permisos de lectura y escritura deben estar configurados en Supabase.

Como la app no tiene inicio de sesión, las políticas del script permiten al rol anónimo subir, leer y eliminar objetos de ese bucket. No guardes imágenes sensibles allí; para restringir el acceso por persona, primero habría que añadir autenticación.

## Empezar

Desde PowerShell, en esta carpeta:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\install-node.ps1
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\npm.ps1 install
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\npm.ps1 run dev
```

Abre la dirección local que muestra Vite. Para compilar la aplicación:

```powershell
powershell.exe -NoProfile -ExecutionPolicy Bypass -File .\npm.ps1 run build
```
