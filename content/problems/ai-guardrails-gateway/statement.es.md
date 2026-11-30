# Gateway de guardarraíles y redacción de datos personales

## El producto

Tu empresa tiene un asistente para clientes en su app móvil. Antes de que el mensaje de un usuario llegue al modelo de lenguaje, tu servicio del asistente lo envía a un clasificador de seguridad que alojas tú mismo en NVIDIA Triton. El clasificador marca los mensajes peligrosos y encuentra datos personales (números de tarjeta, direcciones, teléfonos) para que el servicio los oculte antes de que el texto salga hacia la API de Claude. La regla del equipo legal es estricta: un mensaje sin comprobar nunca llega al modelo. Si la comprobación no se puede hacer, el mensaje se rechaza y se pide al usuario que lo intente de nuevo.

El mismo servicio del asistente atiende también el resto de la API de la app, sobre todo usuarios que abren sus conversaciones anteriores, que se leen de una base de datos y no tocan ningún modelo.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 1000 peticiones/s |
| Latencia p95 | 500 ms o menos |
| Disponibilidad | 99 % o más |
| Errores | 1 % o menos |
| Presupuesto | 200 000 $ al mes |

## El tráfico

- **Enviar un mensaje al asistente** (4 %). La petición puede pasar por un API Gateway, llega a tus Servidores de aplicaciones, y el Servidor de aplicaciones llama al clasificador (una tarjeta de Inferencia de modelos con Tipo de modelo Clasificador) y después al modelo de chat. Las dos llamadas son obligatorias. Un mensaje lleva unos 400 tokens (900 en el p95: las instrucciones, los últimos turnos y el mensaje nuevo), y la respuesta tiene unos 50 tokens (100 en el p95). En Triton una comprobación tarda alrededor de una décima de segundo; la API de Claude tarda unos 1,7 s en una respuesta típica.
- **Abrir una conversación anterior** (96 %). La petición puede pasar por el API Gateway, llega a tus Servidores de aplicaciones, y el Servidor de aplicaciones lee la conversación de la base de datos de conversaciones. Hay unos 2 000 000 de conversaciones, y algunas se abren mucho más que otras (una popularidad Zipf de 0,8).

Un Servidor de aplicaciones mantiene ocupado su hueco mientras duran sus llamadas. Tu cuenta permite a la API de Claude 4000 peticiones por minuto y 2 000 000 de tokens por minuto (el simulador los aplica a cada tarjeta de API de Claude, y el Inspector los muestra, sin poder cambiarlos). El cliente se rinde a los 5 s.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay una prueba oculta más, y solo ves su nombre: **El clasificador de seguridad se vuelve lentísimo**. Permite un 3 % de errores y un 97 % de disponibilidad, porque un mensaje que no se puede comprobar tiene que rechazarse. Tu diseño tiene que pasar las dos.
