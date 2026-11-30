# Editorial

## Adónde va la carga

En una tarde normal la tubería es sencilla. 400 eventos por segundo, unos 0,1 s de trabajo cada uno en el actualizador de seguimiento, así que hay entre 40 y 55 eventos en proceso en cada momento. Un Stream da cada partición a un solo hueco a la vez, así que las Particiones y los huecos consumidores se dimensionan juntos, con margen.

La prueba oculta no va de carga. De 20 s a 40 s, una quinta parte de los eventos del servicio de pedidos (unos 80 por segundo) se escriben en un esquema que el actualizador de seguimiento no sabe leer. Cada uno llega a la cabeza de su partición y se queda ahí: el consumidor lo reintenta sin fin, y todos los eventos que hay detrás esperan. Con 80 eventos malos por segundo repartidos entre las particiones, todas tienen uno en cuestión de segundos. La reversión a los 40 s detiene los eventos malos nuevos, pero no puede retirar los que ya están en el log.

Y el servicio de pedidos no ve nada. Sus publicaciones salen bien. El equipo que hizo el cambio no tiene ninguna señal de que algo vaya mal; el único síntoma es una tabla de seguimiento que deja de moverse.

## El diseño de referencia

Un AWS ALB envía el tráfico a 2 Servidores de aplicaciones Go (el servicio de pedidos). Publican en un Stream Apache Kafka con 96 Particiones y **"Validar esquemas al publicar (registro de esquemas)" activado**. 12 Workers Celery (96 huecos, uno por partición) lo consumen y escriben cada evento en una tabla de seguimiento Amazon DynamoDB. Cuesta unos 1.813 $ al mes: 840 $ de los Workers, 655 $ de DynamoDB (se factura por escritura), 153 $ de Kafka, 140 $ de los Servidores de aplicaciones y 25 $ del ALB.

En una tarde normal un evento llega a la tabla de seguimiento en unos 0,29 s en el p95, y los Workers están ocupados en torno al 55 %. Con 64 Particiones y 8 Workers el p95 es el mismo, pero los Workers van ocupados en torno al 83 %, con poco margen para una tarde con más trabajo; 96 los mantiene cerca de la mitad.

Durante la versión mala, el registro de esquemas rechaza cada evento incompatible al publicarlo. El servicio de pedidos recibe un error en el acto: falla en torno al 4,5 % de las peticiones de la prueba, por debajo del 8 % que permite la prueba, y fallan donde se hizo el cambio. Ningún evento ilegible entra en el stream, así que ninguna partición se detiene: el p95 se queda en unos 0,29 s, y cuando se revierte la versión a los 40 s los errores también se acaban. Los eventos rechazados cuentan como errores, no como perdidos: el servicio de pedidos sabe que no los publicó y puede volver a enviarlos cuando esté arreglado.

El registro de esquemas es lo que convierte el cambio de un productor en un problema del productor. En un sistema real, el registro también guarda la regla de compatibilidad (hacia atrás, hacia delante o completa): un campo nuevo con valor por defecto pasa, un campo renombrado o eliminado se rechaza. Cada equipo sigue desplegando a su ritmo, y solo un cambio incompatible se detiene, en la puerta.

Para el reto de coste, un diseño de prueba se queda en el 77 % del coste de la referencia, por debajo del objetivo del 80 %. Mantiene las 96 Particiones y la validación de esquemas, con 1 Servidor de aplicaciones y 7 Workers (56 huecos), lo que lleva a los consumidores más cargados.

## Por qué falla el primer intento

El primer intento es el mismo diseño sin la validación de esquemas. Cuesta los mismos 1.813 $ y supera "Una tarde normal" con el mismo p95 de 0,29 s.

"Una versión del servicio de pedidos escribe una quinta parte de sus eventos en un formato nuevo, y se revierte a los 20 s" lo rompe. El stream acepta todos los eventos malos. En cuestión de segundos todas las particiones están atascadas detrás de uno, los Workers bajan a un 13 % de ocupación a lo largo de la prueba (siguen reintentando registros que no saben decodificar) y DynamoDB factura unos 154 $ al mes en vez de unos 629 $, porque casi nada le llega. El p95 llega a unos 66 s, lo máximo que mide el simulador: los eventos publicados después de los 20 s esperan hasta el final de la prueba y cuentan con su edad. El servicio de pedidos no vio ningún error (0 %), así que en una empresa real nadie lo revertiría en un buen rato.

Más consumidores no ayudan. Con 384 Particiones y 48 Workers (unos 4.333 $ al mes), el p95 sigue en unos 66 s: más particiones solo significa más particiones que bloquear.

La clave es dónde se ve el fallo. Sin validación, un cambio incompatible se acepta en silencio y rompe la tubería de otro. Con ella, falla al publicar, en la tasa de errores del propio productor, durante su propio despliegue.

## Lo que el simulador deja fuera

No hay una tarjeta de registro de esquemas: la validación es un ajuste del Stream, y aquí no cuesta nada. Un registro real es un servicio con su propia latencia (los clientes guardan los esquemas en caché, así que normalmente son unos milisegundos la primera vez) y su propia disponibilidad. Las reglas de compatibilidad no se simulan; la prueba simplemente marca una parte de los eventos como incompatibles. Un consumidor real también podría redesplegarse con el esquema nuevo, o enviar a mano los registros ilegibles a un topic de mensajes fallidos; las dos cosas necesitan que alguien se dé cuenta primero, y un topic de fallidos dejaría la tabla de seguimiento sin esos cambios de estado. No se juzga si el contenido de la tabla de seguimiento es correcto.

## Cosas que probar

- Desactiva la validación de esquemas en la referencia y ejecuta la prueba oculta: mismo diseño, mismo coste, un stream que se para.
- Dale al primer intento 384 Particiones y 48 Workers y vuelve a ejecutar la prueba oculta.
- Con la validación activada, compara los errores de la prueba oculta con su límite del 8 %, y piensa en lo que vería el otro equipo en sus paneles.
