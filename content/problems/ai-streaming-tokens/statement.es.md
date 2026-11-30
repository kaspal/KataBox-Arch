# Enviar tokens en streaming a 1 millón de usuarios

## El producto

Tu app de asistente para el público tiene un millón de personas con ella abierta en una tarde entre semana. La app mantiene un WebSocket abierto con tus pasarelas, y cuando alguien envía un mensaje, la respuesta vuelve por él token a token. La gente juzga la app por lo rápido que aparecen las primeras palabras; una vez que la respuesta fluye, la van leyendo. Ejecutas tú mismo un modelo de pesos abiertos, con vLLM, en nodos de GPU que alquilas por meses. La parte de más trabajo de la tarde trae la mitad más de mensajes durante unas horas.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Usuarios con la app abierta | 1 000 000, al menos el 95 % conectados |
| Tráfico pico | 100 mensajes/s |
| Tiempo hasta el primer token, p95 | 1 s o menos |
| Latencia p95 (la respuesta entera) | 20 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 28 000 $ al mes |

## El tráfico

- **Usuarios con el asistente abierto**. Un millón de clientes mantienen un WebSocket con tus tarjetas de Gateway de WebSocket. Una instancia de pasarela mantiene hasta sus Conexiones máximas, y no más de las que permite su Memoria a 20 KB por conexión.
- **Enviar un mensaje y recibir la respuesta en streaming** (el 100 % de los mensajes). El mensaje llega por el WebSocket, la pasarela lo pasa a tus Servidores de aplicaciones, y estos llaman a una tarjeta de Inferencia de modelos para una respuesta de chat. Un Servidor de aplicaciones mantiene su hueco hasta que toda la respuesta se ha enviado. Un mensaje envía unos 1000 tokens al modelo (la conversación hasta ahora; 2000 en el p95) y recibe una respuesta típica de unos 300 tokens (700 en el p95). Una respuesta tarda varios segundos en llegar, así que la app la espera hasta 60 s: pon el Tiempo límite del Cliente en 60 000 ms.

## Tus GPU

Usa tarjetas de Inferencia de modelos **vLLM en GPU** y mantén las velocidades de la tarjeta: el primer token llega tras 200 ms más la lectura del prompt a 5000 tokens por segundo, y después una respuesta sola se escribe a 80 tokens por segundo. Una GPU escribe hasta **Huecos de lote por GPU** respuestas a la vez, y cada respuesta del lote frena a las demás: con un lote lleno, cada una se escribe a la mitad de velocidad. Un mensaje que encuentra todos los huecos ocupados espera, y esa espera forma parte de su tiempo hasta el primer token. Tu modelo y sus conversaciones caben como mucho en **64 respuestas a la vez en una GPU**: deja los Huecos de lote por GPU en 64 o menos.

Una tarjeta vLLM es un grupo de nodos de GPU; sus **Instancias** son sus GPU, y cada una cuesta 734 $ al mes.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, en el pico, con un millón de usuarios conectados.

Hay una prueba oculta más, y solo ves su nombre: **El pico de la tarde: 1,5 veces los mensajes durante 3 minutos**. Un pico real dura horas; 3 minutos bastan para que se vea cualquier cola. Tu diseño tiene que pasar las dos.
