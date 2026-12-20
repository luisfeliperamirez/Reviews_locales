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

Ejecuta [`supabase/schema.sql`](./supabase/schema.sql) y [`supabase/storage.sql`](./supabase/storage.sql) en el editor SQL de Supabase. El esquema crea `restaurantes` (`id`, `nombre`, `tipo_comida`, `direccion`, `imagen_path`, `estado`, `fecha_visita`) y `resenas` (`id`, `restaurante_id`, `autor`, `calificacion`, `precio_aproximado`, `volveria`, `platillo_favorito`, `comentario`, `imagen_path`, `created_at`). Las imágenes de restaurantes y reseñas son opcionales; se cargan en el bucket privado `restaurant-images` y se guardan sus rutas en `imagen_path`. Las imágenes deben ser JPG, PNG, WebP o GIF y pesar hasta 5 MB. Las URL firmadas duran 24 horas. Desde `/admin` también se pueden subir imágenes nuevas al crear registros o reemplazar las existentes al editarlos; si no se elige un archivo, la imagen actual se conserva. `precio_aproximado` es numérico y `volveria` booleano. El primer envío de reseña cambia el estado del restaurante a `visitado` y registra la fecha local. El autor se recuerda en el almacenamiento local del navegador.

### Acceso de administrador

La ruta `/admin` solicita únicamente usuario y contraseña. Supabase Auth requiere internamente un identificador con formato de correo, así que la aplicación convierte el usuario (3–32 caracteres: letras, números, punto, guion o guion bajo) a un alias técnico terminado en `@admin.invalid`; no se usa ni se solicita un correo real. No hay registro desde la aplicación y solo la cuenta cuyo UUID esté en `admin_account` obtiene permisos de administrador.

Al crear **un** usuario en Supabase Authentication, usa como email interno `<usuario>@admin.invalid`, establece la contraseña y confirma la cuenta manualmente. Por ejemplo, para el usuario `admin`, el identificador interno es `admin@admin.invalid`. Luego registra su UUID en el SQL Editor:

```sql
insert into public.admin_account (singleton, user_id)
select true, id
from auth.users
where email = 'admin@admin.invalid'
on conflict (singleton) do update set user_id = excluded.user_id;
```

Ejecuta ambos scripts SQL después de cualquier cambio de permisos. Los visitantes mantienen permiso para consultar, agregar restaurantes y publicar reseñas; solo la cuenta autorizada puede editar o eliminar registros. El bucket no permite borrar imágenes de forma anónima. Al desplegar un sitio estático, configura una regla de rewrite de `/*` a `/index.html` para que la ruta `/admin` cargue la aplicación.

Las políticas de Storage permiten que visitantes suban y lean imágenes para los formularios públicos. Solo la cuenta administradora puede eliminar objetos. No guardes imágenes sensibles en este bucket.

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
