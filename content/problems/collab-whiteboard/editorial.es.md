# Solución comentada

## Adónde va la carga

Las peticiones son ligeras. 2400 trazos y 600 aperturas de pizarra por segundo llegan al Board service, que los guarda o los lee en PostgreSQL. Un App Server en Go con sus 2 instancias por defecto está ocupado en torno al 32 %.

Las conexiones también son ligeras. 60 000 navegadores ocupan unos 20 KB cada uno de la memoria de una pasarela, unos 1,2 GB en total, y una instancia de Socket.IO mantiene hasta 100 000 conexiones.

La carga son los mensajes que envían las pasarelas. Cada actualización va a todos los demás de la misma pizarra. Con n personas en una pizarra, cada una recibe n − 1 actualizaciones por segundo, y la pizarra cuesta n × (n − 1) mensajes por segundo: el coste crece con el cuadrado del tamaño de la pizarra, no con el número de personas. En una jornada normal, las pizarras de 4 hacen que cada conexión reciba 3 actualizaciones por segundo: 60 000 × 3 = 180 000 mensajes por segundo. Una instancia de Socket.IO envía 50 000.

La prueba oculta «Día de talleres: las pizarras se llenan» mantiene las mismas 60 000 personas pero las pone en pizarras de 13: cada conexión recibe 12 actualizaciones por segundo, cuatro veces más. Ahora las pasarelas tienen que enviar 720 000 mensajes por segundo.

## El diseño de referencia

Los navegadores se conectan a través de un AWS NLB, que admite WebSockets, a 3 tarjetas de pasarela Socket.IO de 7 instancias cada una. El mismo balanceador de carga manda las peticiones al Board service (Go, 2 instancias), que guarda los trazos y lee las pizarras en PostgreSQL y publica cada trazo en un Redis Pub/Sub. Un servicio de reenvío (Go, 2 instancias) lo consume y pasa el trazo hacia las pasarelas de la pizarra.

Cuesta unos 2071 $ al mes: 1470 $ por las 21 instancias de pasarela, 260 $ por PostgreSQL, 140 $ cada uno por el Board service y el servicio de reenvío, 36 $ por el Redis Pub/Sub y 25 $ por el NLB. «Una jornada normal» pasa con un p95 de unos 1,0 ms y sin errores.

Por qué 21 instancias: envían hasta 21 × 50 000 = 1 050 000 mensajes por segundo. En una jornada normal se usa en torno al 17 %; en el taller, 720 000 por segundo son en torno al 69 %. «Día de talleres: las pizarras se llenan» pasa con un p95 de unos 1,0 ms y sin errores: ninguna actualización espera.

Las pasarelas se dimensionan por mensajes, no por conexiones: 21 instancias podrían mantener 2 100 000 conexiones, 35 veces lo necesario. Esa es la idea del problema. La referencia deja todas las propiedades de las pasarelas en su valor por defecto; Mensajes por segundo representa lo que puede enviar una instancia.

Para el reto de coste, un diseño de prueba sale por unos 1441 $, el 70 % de la referencia. Usa 3 tarjetas de pasarela de 5 instancias (750 000 mensajes por segundo, en torno al 96 % usado en el taller), una instancia del Board service, una del servicio de reenvío y Aurora PostgreSQL. Pasa casi sin margen.

## Por qué falla el primer intento

Un primer intento habitual dimensiona las pasarelas como lo harías para una app de chat, por conexiones: 60 000 caben en una instancia, así que 2 tarjetas de 2 instancias dan margen de sobra y aguantan perder una tarjeta. Todo lo demás es igual. Cuesta unos 881 $ al mes.

Supera «Una jornada normal»: 4 instancias envían hasta 200 000 mensajes por segundo, y hacen falta 180 000, así que nada espera y el p95 es de unos 1,0 ms. Es el 90 % de lo que pueden enviar, y la jornada normal no lo castiga.

El taller lo rompe. 720 000 mensajes por segundo se encuentran con 200 000 por segundo de capacidad de envío. Los otros 520 000 por segundo esperan en las colas de las pasarelas, y la cola no deja de crecer: una actualización espera detrás de todo lo anterior. El p95 llega a unos 149 439 ms, más de dos minutos, frente a un límite de 150 ms. Ninguna petición falla y todo el mundo sigue conectado; los cursores y los trazos simplemente llegan con minutos de retraso, que para una pizarra es lo mismo que estar rota.

Añadir instancias lo arregla, pero solo si son suficientes: 2 tarjetas de 7 (700 000 por segundo) siguen quedándose atrás, con un p95 de unos 1635 ms. 3 tarjetas de 5 (750 000 por segundo) pasan, con poco margen. Las 21 de la referencia guardan en torno a un 30 % para pizarras todavía más grandes.

## Lo que el simulador deja fuera

Aquí cada conexión recibe el ritmo medio de la plataforma; las pizarras reales son distintas, y una pizarra enorme (una reunión de toda la empresa con cientos de personas) también calentaría su propia pasarela, por eso los sistemas reales reparten a quienes miran una pizarra grande entre varias pasarelas y descartan o fusionan actualizaciones del cursor cuando una pizarra está llena. Los clientes reales además limitan sus propias actualizaciones del cursor bajo carga. El trabajo del servicio de reenvío de buscar qué pasarelas tienen a quienes miran una pizarra, y el orden de los trazos de una pizarra, no se simulan. La memoria de las pasarelas y su CPU para TLS y para los latidos también quedan fuera.

## Cosas que probar

- Ejecuta «Día de talleres: las pizarras se llenan» sobre la referencia con 2 tarjetas de 7 instancias. ¿Cuánto crece el p95?
- Junta las 21 instancias en una sola tarjeta. ¿Qué cambia en el taller, y qué cambiaría si esa tarjeta cayera?
- En el primer intento, sube solo una tarjeta de pasarela a 10 instancias. ¿Desaparece la cola?
