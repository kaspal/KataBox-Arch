# Solución comentada

## Adónde va la carga

En el pico, 960 peticiones por segundo abren una conversación: el Servidor de aplicaciones lee DynamoDB y responde en pocos milisegundos. 40 por segundo envían un mensaje: el Servidor de aplicaciones llama al clasificador (unos 5 ms para empezar, 400 tokens leídos a 5000 por segundo y una etiqueta, alrededor de 0,1 s) y después a la API de Claude (1,1 s hasta el primer token, luego 50 tokens a 100 por segundo, unos 1,7 s; una respuesta larga de 100 tokens tarda unos 2,3 s). El Servidor de aplicaciones ocupa un hueco durante todo eso.

Así que los mensajes, el 4 % del tráfico, ocupan la mayoría de los huecos: 40 × 1,8 s son unos 72 huecos en uso, frente a 128 en 2 Servidores de aplicaciones Go (64 cada uno). Las conversaciones necesitan unos 10.

La prueba oculta, "El clasificador de seguridad se vuelve lentísimo", añade 4000 ms a cada comprobación de la tarjeta Triton desde los 30 s hasta los 70 s de una ejecución de 120 s. Un mensaje espera ahora unos 4,1 s su comprobación y luego 1,7 s el modelo, más que los 5 s del cliente. Todos los mensajes de esos 40 s fallan sea cual sea el diseño: la regla dice que un mensaje sin comprobar se rechaza. Eso es alrededor del 1,3 % de la ejecución, y la prueba permite un 3 %. La pregunta es qué más falla con ellos.

## El diseño de referencia

Kong como API Gateway, 2 Servidores de aplicaciones Go, una tarjeta de Inferencia de modelos NVIDIA Triton con Tipo de modelo Clasificador (sus 2 instancias por defecto), una tarjeta de API de Claude y una tabla DynamoDB de conversaciones, todo con sus valores por defecto. Cambian dos propiedades del Servidor de aplicaciones:

- **Tiempo límite de llamada de 3000 ms.** El Servidor de aplicaciones abandona cualquier llamada que tarde más. El tiempo límite es por Servidor de aplicaciones, no por dependencia, así que tiene que quedar por encima de la llamada sana más lenta: una respuesta larga del modelo tarda unos 2,3 s. Con 2500 ms el diseño también pasa, pero corta las respuestas sanas más largas (alrededor de un 0,04 % de errores en un día normal en lugar de un 0,003 %).
- **Cortocircuito con errores al 50 %.** Cuando al menos 20 llamadas al clasificador de los últimos 10 s han fallado en esa proporción, el cortocircuito se abre durante 30 s (el "Cortocircuito abierto durante" por defecto) y cada comprobación falla al instante, sin llamada. El mensaje se rechaza en pocos milisegundos, como quiere la regla, y su hueco vuelve a quedar libre.

Cuesta unos 157 585 $ al mes: unos 152 911 $ de tokens del modelo, 2750 $ de Kong (sobre todo por petición), 1468 $ de las dos GPU de Triton, 316 $ de DynamoDB y 140 $ de los Servidores de aplicaciones. Un día normal tiene un p95 de unos 32 ms (las conversaciones son el 96 % del tráfico) y casi ningún error.

En la prueba oculta, las primeras comprobaciones se quedan colgadas 3 s y fallan; alrededor de un segundo después el cortocircuito ha visto suficientes fallos y se abre. A partir de ahí los mensajes se rechazan al instante, y las conversaciones nunca esperan. El cortocircuito se cierra a los 30 s con el clasificador todavía lento, vuelve a saltar 3 s después y sigue abierto pasado el final de la lentitud. La prueba termina con un 1,35 % de errores más o menos, todos ellos mensajes, y un p95 de unos 96 ms.

Para el reto de coste no hay objetivo: la búsqueda no encontró nada por debajo del 80 % del coste de la referencia (lo mejor fue un 99 %). Los tokens son casi toda la factura, y el clasificador es obligatorio.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño sin tiempo límite de llamada ni cortocircuito. Cuesta lo mismo y pasa "Un día normal" con el mismo p95 de unos 32 ms.

Cuando el clasificador se vuelve lento, cada mensaje ocupa su hueco hasta que el cliente se rinde a los 5 s, no 1,8 s: 40 mensajes por segundo × 5 s son unos 200 huecos, y hay 128. Los huecos se llenan de mensajes que ya están perdidos, y las conversaciones hacen cola detrás de ellos y luego se descartan. La prueba termina con un 7,8 % de errores más o menos y un p95 de unos 1735 ms. Un guardarraíl lento ha tumbado la parte del producto que nunca lo llama.

Cada mitad del arreglo se queda corta por separado. Solo con el tiempo límite de 3000 ms, cada mensaje sigue ocupando su hueco 3 s, unos 120 huecos, y las conversaciones siguen esperando: un p95 de unos 1191 ms. Solo con el cortocircuito, una llamada nunca falla antes de que el cliente se rinda, así que el cortocircuito se entera demasiado tarde: alrededor de un 3,3 % de errores. Más Servidores de aplicaciones lo esconden, a un precio que crece con el tráfico: con 3 sigue fallando (un p95 de unos 939 ms); con 4, el doble de huecos, pasa esta prueba, porque 256 huecos pueden aguantar 40 mensajes por segundo durante 5 s cada uno. Un tiempo límite y un cortocircuito no cuestan nada y no dependen de lo cargada que esté la hora.

La idea es esta: una comprobación que debe fallar cerrada también debe fallar rápido. Rechazar la petición es la respuesta segura; esperar a una dependencia que no responde solo extiende la caída a todo lo que comparte sus servidores.

## Lo que el simulador deja fuera

La precisión del clasificador no se simula: nada aquí mide mensajes peligrosos que se cuelan o datos personales que se escapan, y el enmascarado en sí es gratis. El cortocircuito no tiene sondeos de medio abierto: tras su tiempo abierto se cierra y cuenta de nuevo, así que un clasificador todavía lento lo vuelve a hacer saltar en pocas llamadas. Un tiempo límite de llamada se aplica a todas las llamadas que hace un Servidor de aplicaciones; los clientes reales pueden poner uno por dependencia. Las llamadas que el Servidor de aplicaciones abandonó siguen ejecutándose en el clasificador, sin que nadie las quiera. La respuesta del modelo se cuenta hasta su último token; el streaming no se simula. Los precios son los precios didácticos del registro.

## Cosas que probar

- Quita el cortocircuito de la referencia y ejecuta la prueba oculta. Después vuelve a ponerlo y quita el tiempo límite.
- Pon el Tiempo límite de llamada de la referencia en 1000 ms y ejecuta "Un día normal". ¿Qué llamadas corta?
- Dale al primer intento 4 Servidores de aplicaciones y ejecuta la prueba oculta. Después calcula los huecos que necesitaría si los mensajes fueran el 8 % del tráfico.
