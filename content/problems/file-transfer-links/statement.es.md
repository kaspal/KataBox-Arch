# Enlaces para transferir archivos grandes

## El producto

Tienes un servicio para enviar archivos grandes, desde unos cientos de MB hasta decenas de GB. Quien envía sube un archivo y recibe un enlace; los destinatarios abren el enlace y lo descargan. Tus servidores nunca llevan los bytes. La app entrega enlaces firmados, URL de corta duración para un archivo en el almacenamiento de objetos, y los navegadores de quien envía y de quien recibe mueven el archivo, en partes de 16 MB, directamente desde y hacia el almacenamiento de objetos.

Antes de que un enlace quede activo, hay que comprobar que el archivo subido no tiene malware. Para eso usas un proveedor externo de análisis. Un análisis es lento: unos 1,5 segundos de mediana, hasta unos 4 segundos para archivos grandes. El proveedor acepta como mucho 300 análisis por segundo.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 500 peticiones/s |
| Latencia p95 (para una subida terminada, hasta que su enlace está activo) | 10 s o menos |
| Tasa de errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Análisis perdidos o enviados a la cola de mensajes muertos | ninguno |
| Presupuesto | 3300 $ al mes |

## El tráfico

Hay cuatro tipos de petición:

- **Descargar una parte de un archivo con un enlace firmado** (60 %, 300 por segundo). Pasa por tarjetas de borde opcionales directamente al almacenamiento de objetos. Hay 5 000 000 de partes de archivo, y los archivos recientes se descargan más (Zipf 0,9).
- **Subir una parte de un archivo con un enlace firmado** (20 %, 100 por segundo). Pasa por tarjetas de borde opcionales directamente al almacenamiento de objetos.
- **Crear un enlace para compartir** (10 %, 50 por segundo). La app registra el enlace y lo firma, en una base de datos.
- **Terminar una subida** (10 %, 50 por segundo). El navegador de quien envía avisa a la app de que todas las partes están subidas. La app registra la subida en la base de datos, el archivo se envía al proveedor de análisis y después el enlace se marca como activo en la base de datos. La petición puede pasar el trabajo a un broker y sus consumidores antes del análisis, o hacer el análisis ella misma. Su latencia se mide hasta que el enlace está activo.

El proveedor de análisis es un servicio externo, con la latencia y el límite de arriba.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **El proveedor de análisis se vuelve lento**. Tu diseño tiene que superar las dos.
