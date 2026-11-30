# Editorial

## Dónde se nota la rotura

El canario envía eventos con un campo renombrado del segundo 20 al 50, en una cuarta parte de los mensajes de Pedidos. A 300 pedidos por segundo son 30 × 300 × 0,25 = 2250 eventos rotos. La pregunta es dónde se nota cada uno.

Con una Cola normal, en ningún sitio cerca de la causa. El servicio de Pedidos publica, la Cola acepta, y el pedido se responde como un éxito. El problema empieza del lado del otro equipo: un worker de facturas no puede leer el evento, la Cola se lo vuelve a entregar tres veces (cada entrega le cuesta al worker sus 100 ms), y después pasa a la Cola de mensajes fallidos. Cada pedido roto acaba ahí, sin factura, hasta que el equipo de Facturación lo encuentra, lo arregla y lo reenvía. En los paneles del equipo de Pedidos no se mueve nada.

Con el esquema validado al publicar, el evento roto nunca entra en la Cola. Se rechaza mientras la petición de Pedidos aún espera su respuesta, así que el error aparece en el servicio de Pedidos, durante su propio canario, donde una reversión lo arregla. Los workers del equipo de Facturación solo ven eventos que cumplen el contrato.

El rechazo tiene un precio: un pedido rechazado es un error. 2250 pedidos rechazados de las 54 000 peticiones de la prueba son alrededor del 4,2 %, por encima del límite del 1 %. Pero la rotura es por mensaje: una instancia del canario lo envía, una antigua no. Un reintento del pedido rechazado es una petición nueva, y llega a una instancia antigua tres veces de cada cuatro. Con 2 reintentos, un pedido solo falla si los tres intentos están rotos: uno de cada 64, unos 140 pedidos, alrededor del 0,26 % de la prueba.

## El diseño de referencia

Un AWS ALB envía las peticiones de la tienda web a 2 App Servers Go (el servicio de Pedidos) y 2 Microservicios Generic (la API de Facturación). El servicio de Pedidos publica cada pedido en una Cola RabbitMQ con "Validar esquemas al publicar (registro de esquemas)" activado. 8 workers de facturas Celery la consumen y escriben las facturas en una base de datos de Facturación PostgreSQL, que lee la API de Facturación. Una Cola de mensajes fallidos sigue conectada a la Cola para los fallos que no tienen nada que ver con el contrato. Los Reintentos de la tienda web son 2.

Cuesta unos 1195 $ al mes: 560 $ de los workers de facturas, 260 $ de PostgreSQL, 140 $ por el servicio de Pedidos y otros 140 $ por la API de Facturación, 70 $ de RabbitMQ y 25 $ del ALB. La Cola de mensajes fallidos no cuesta nada mientras siga vacía.

En "Un día normal" el p95 es de unos 235 ms, sin errores: una factura se escribe unos cientos de milisegundos después del pedido. Los workers de facturas están ocupados en torno al 60 %. Son 8 porque 300 facturas por segundo, cada una ocupando un hueco unos 0,13 s con su escritura en la base de datos, mantienen ocupados unos 38 huecos, y 2 workers de 8 huecos (el valor por defecto) solo tendrían 16.

"El canario del equipo de Pedidos renombra un campo en una cuarta parte de sus mensajes durante 30 s" rechaza unas 2980 publicaciones (los pedidos rotos y los reintentos rotos). Falla alrededor del 0,26 % de las peticiones, por debajo del límite del 1 %, no va nada a la cola de mensajes fallidos, no se pierde nada, y el p95 se queda en unos 254 ms.

Por qué hacen falta los dos cambios: sin los reintentos de la tienda web, la validación de esquemas sola da alrededor de un 4,16 % de errores en el canario, porque cada pedido roto se responde como un fallo. Los reintentos solos no ayudan a una Cola normal: la publicación sale bien, así que no hay nada que reintentar, y los pedidos rotos siguen yendo a la Cola de mensajes fallidos.

Para el reto de coste, la búsqueda encontró un diseño que pasa todas las pruebas por unos 775 $ (el 65 % de la referencia). El reto es llegar al 65 % del coste de la referencia: la referencia guarda margen en cada capa, y otros productos son más baratos.

## Por qué falla el primer intento

Un primer intento habitual es el diseño que tenían los equipos: las mismas tarjetas, una Cola RabbitMQ normal con una Cola de mensajes fallidos, y la tienda web sin reintentos. Cuesta los mismos 1195 $ y pasa "Un día normal" con un p95 de unos 235 ms.

En el canario no informa de ningún error. El servicio de Pedidos publica los eventos rotos y responde a cada pedido como un éxito. Del lado de Facturación, cada evento roto falla cuatro veces y pasa a la cola de mensajes fallidos: unos 2269 pedidos acaban en la Cola de mensajes fallidos, frente a un límite de 0. Las reentregas también les cuestan a los workers de facturas unos 14 puntos de ocupación (alrededor del 74 % en vez del 60 %), y el p95 sube a unos 385 ms. Sin la Cola de mensajes fallidos es peor: esos mismos 2269 pedidos se pierden.

Añadir reintentos a este diseño no cambia nada: siguen yendo unos 2269 pedidos a la cola de mensajes fallidos, porque la publicación nunca falló.

La idea es esta: un contrato de datos solo vale algo si se comprueba donde se producen los datos. Un consumidor que encuentra la rotura solo puede reintentar y apartar los mensajes, y la limpieza le cae al equipo que no la causó. Comprobada al publicar, la rotura es un error en el propio despliegue del productor, lo bastante pequeño para reintentarlo y lo bastante visible para revertirlo.

## Lo que el simulador deja fuera

El registro de esquemas es aquí una propiedad de la Cola: una comprobación al publicar que no cuesta nada. Un registro real (Confluent Schema Registry, AWS Glue Schema Registry) es un servicio aparte al que llama la librería cliente del productor, con su caché; puede ir lento o caerse, y eso no se modela. Las reglas de compatibilidad (hacia atrás, hacia delante, completa) tampoco se modelan: un mensaje simplemente cumple el contrato o no. El canario se modela por mensaje, como una parte de las publicaciones del servicio de Pedidos, y no por instancia; un reintento es un sorteo nuevo, que es como suele caer un reintento detrás de un balanceador de carga. La reversión del equipo de Pedidos está fija a los 30 s: el simulador no la adelanta cuando los errores se ven, que es la ventaja real en producción. El reenvío de los mensajes fallidos no se simula.

## Cosas que probar

- Desactiva la validación de esquemas en la referencia y ejecuta el canario. ¿Adónde van los pedidos rotos, y qué ve el servicio de Pedidos?
- Pon los Reintentos de la tienda web en 0 en la referencia. Compara la tasa de errores con lo que da la fórmula 2250 ÷ 54 000.
- Quita la Cola de mensajes fallidos del primer intento y vuelve a ejecutar el canario.
