# Copia cifrada de Cambios Daniel

Un Worker privado por credencial atiende una sola libreta. La app sigue funcionando y descargando copias locales cuando no hay internet. El usuario inicia cada copia manualmente.

Para desplegar en la cuenta de Cloudflare del titular, publica el Worker con la configuración de `wrangler.jsonc` y genera un código aleatorio privado de al menos 128 bits. Configura `HUELLA_DE_ACTIVACION` con el SHA-256 en hexadecimal del código en UTF-8, sin salto de línea. El servicio exige ese código únicamente al crear la primera copia. Entrégalo al titular de forma privada. No incluyas el código en Git ni en el paquete web. El origen web permitido está en `worker.mjs`.

Comprueba que `/estado` responde con versión 1 y que `/copia` requiere identificación. Guarda la URL HTTPS real del Worker (sin barra final) en `servicio.json`, compila en `fuente` y publica GitHub Pages. Con URL nula la app ofrece las copias locales habituales.

Para probar desde esta carpeta se necesita Node 24. Instala previamente las dependencias de `fuente` y luego ejecuta `npm ci` y `npm test` aquí. La prueba usa una base SQLite aislada de Miniflare y datos ficticios. No toca Cloudflare.
