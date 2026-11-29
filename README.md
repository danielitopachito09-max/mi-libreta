# Cambios Daniel para iPhone

Registra cambios entre USDT y efectivo. Consulta tu ganancia de lunes a domingo, anota tus deudas en **Yo debo** y las cuentas por cobrar en **Me deben**. Puedes registrar cobros parciales y consultar su historial. En un cambio, marca **Me pagan después** para llevar la comisión a Me deben. En **Ahorros**, anota cuánto apartas para tu primer fondo de 100 USD. Los datos se guardan en el dispositivo. Cada teléfono o computadora tiene su propia libreta.

## Publicar en GitHub

1. En la computadora, crea un repositorio nuevo llamado `mi-libreta`. Con GitHub Free, elige **Public**. Puedes marcar **Add a README file** para ver el botón **Add file** al abrir el repositorio.
2. Descomprime el ZIP con **Extraer todo**. En GitHub, abre tu repositorio y pulsa **Add file → Upload files**. Arrastra el contenido de la carpeta extraída. Comprueba que veas **index.html** directamente en la lista principal. Pulsa **Commit changes**. El ZIP contiene la app vacía. Guarda tus copias personales de datos fuera del repositorio.
3. Abre **Settings → Pages**. En **Source** elige **Deploy from a branch**. Selecciona **main**, luego **/ (root)** y **Save**.
4. Cuando aparezca **Visit site**, abre ese enlace en Safari en tu iPhone.

## Ponerla en la pantalla de inicio

En Safari pulsa **Compartir** (el cuadrado con flecha hacia arriba) y **Agregar a inicio** o **Añadir a pantalla de inicio**. Si aparece **Abrir como app web**, actívalo. Toca **Agregar**. Abre **Cambios Daniel** desde el ícono con internet la primera vez. Cuando al pie aparezca **Disponible sin internet**, puedes usarla sin conexión.

## Traer tus cambios, deudas y ahorros

1. En la aplicación anterior, abre **Copia de seguridad → Descargar copia**.
2. Guarda ese archivo JSON en **Archivos** de tu iPhone. Es una copia privada de tus cuentas.
3. En el ícono de **Cambios Daniel** que acabas de añadir, toca **Traer mi copia anterior**, luego **Abrir una copia guardada**. Elige el archivo, revisa cuántos movimientos encontró y pulsa **Confirmar restauración**. La restauración reemplaza lo que haya en esa libreta.
4. Descarga otra copia después de registrar movimientos importantes y antes de borrar datos del navegador o cambiar de teléfono. En una pantalla pequeña, **Copia de seguridad** es el botón de la flecha hacia abajo que aparece arriba.

## Editar el código

El sitio ya está listo para publicar. La carpeta **fuente** contiene el código editable de la libreta y sus instrucciones de compilación.

## Proteger la libreta con PIN

En el iPhone, pulsa **Activar PIN**, elige seis números y repítelos. Guarda la clave de recuperación en un lugar privado y confirma el último grupo. Al activar el PIN se cifran los movimientos existentes en ese dispositivo. Se vuelve a bloquear al salir de la app. **Olvidé mi PIN** permite elegir otro con la clave de recuperación. Las nuevas copias se abren con esa clave. Conserva las copias anteriores en un lugar seguro, ya que siguen en su formato original.
