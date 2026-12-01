# Verificación de correo

## El producto

Llevas el alta de una aplicación nueva. Una persona escribe una dirección de correo y una contraseña, tu servicio crea la cuenta, guarda un token de verificación y envía un correo con un enlace. La persona pulsa el enlace y la cuenta queda verificada. El correo puede tardar un poco: unos segundos en un día normal, hasta un minuto en uno muy ocupado. Un alta que falla no está bien: esa persona se va. Tu proveedor de correo envía tantos correos al día como quieras, pero como mucho 100 por segundo. El mes que viene es el día de lanzamiento, y el equipo de marketing espera el doble de altas durante un rato.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 100 peticiones/s |
| Latencia p95 | 10 000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 900 $ al mes |
| Mensajes perdidos | Ninguno |

## El tráfico

- **Darse de alta y recibir un correo de verificación** (60 %). La petición puede pasar por un balanceador de carga, llega a tus App Servers y estos escriben la cuenta nueva y su token en el almacén de datos. Después el correo sale a través del proveedor de correo. Si el App Server lo entrega a una cola, un Worker lo toma de la cola y llama al proveedor. Sin cola, el App Server llama él mismo al proveedor, y la respuesta lo espera. La latencia se mide desde la petición hasta que el proveedor acepta el correo.
- **Pulsar el enlace del correo** (40 %). La petición puede pasar por un balanceador de carga, llega a tus App Servers y estos marcan la cuenta como verificada en el almacén de datos.

El proveedor de correo responde en unos 200 ms de mediana, con una cola lenta que llega a 1000 ms en el p99. Te acepta como mucho 100 llamadas por segundo, y rechaza al momento una llamada que pase de ese límite.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Día de lanzamiento: el doble de altas durante un minuto**. Tu diseño tiene que superar las dos.
