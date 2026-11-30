# Solución comentada

## Adónde van los huecos

Cada segundo tocan 1000 comprobaciones. Cada una ocupa un hueco de Worker durante los 5 ms de preparación, la llamada al sitio y la escritura del resultado. Los sitios responden en unos 150 ms de mediana, pero la cola lenta sube la media a algo más de 200 ms, así que en un minuto normal hay unos 230 huecos ocupados en todo momento.

El hosting compartido lleva el 5 % de las comprobaciones: 50 por segundo. Cuando rechaza las conexiones, cada una de esas llamadas falla tras más o menos un segundo, lo que añade unos 50 huecos ocupados. Eso no hace daño. Cuando deja de responder, cada llamada espera 20 segundos más. Si los Workers se sientan a esperar, el hosting compartido solo necesita unos 1000 huecos, cuatro veces toda la carga normal, y las comprobaciones de todos los demás sitios hacen cola detrás.

Así que el número que importa no es cuántas comprobaciones fallan, sino cuánto tiempo se le permite a una comprobación fallida ocupar su hueco.

## El diseño de referencia

Un Scheduler cron, el reloj de comprobaciones, publica cada comprobación pendiente en una Queue RabbitMQ. Los dos quedan con sus valores por defecto. Una sola tarjeta Worker Celery, Checkers, la consume:
- 8 instancias con una concurrencia de 64, subida desde 8 porque una comprobación pasa casi todo su tiempo esperando al sitio: 512 huecos;
- un tiempo de servicio de 5 ms, bajado desde los 100 ms por defecto, porque preparar una petición es rápido;
- un timeout de llamada de 2000 ms, la regla del enunciado: pasados 2 segundos el sitio cuenta como caído, así que el Worker deja de esperar, libera el hueco y registra «caído».

Los resultados van a una Time-Series Database InfluxDB con sus valores por defecto. El diseño cuesta unos 834 $ al mes: 560 $ los Checkers, 184 $ InfluxDB, 70 $ RabbitMQ y 20 $ el cron.

En «Un minuto normal» el tiempo de comprobación p95 es de unos 658 ms, casi todo la propia cola lenta de los sitios, y los Checkers están ocupados en torno al 45 %. 2000 ms queda muy por encima del p99 de los sitios, 1200 ms, así que el timeout casi no corta ninguna comprobación sana.

«El hosting compartido rechaza las conexiones» da un p95 de unos 868 ms: las llamadas rechazadas fallan rápido y se registran como caídas. «El hosting compartido deja de responder» añade 20 segundos a cada llamada al hosting compartido desde el segundo 20, durante 30 segundos. Cada una de esas llamadas termina ahora en el timeout de 2 segundos. El p95 vuelve a ser de unos 868 ms, los Checkers están ocupados en torno al 54 % y no se pierde nada.

Para el reto de coste, un diseño de prueba sale por 604 $, el 72 % de la referencia: el mismo timeout con 5 instancias de Checkers y una planificación de Temporal en lugar del cron. La referencia mantiene 8 instancias para dejar margen a un minuto con más carga que el pico indicado.

## Por qué falla el primer intento

Un primer intento habitual es el mismo reloj, la misma cola y la misma base de datos, con los Checkers dimensionados para el minuto normal y sin timeout de llamada: 6 instancias con una concurrencia de 64, 384 huecos. Cuesta unos 694 $, y en «Un minuto normal» está ocupado en torno al 60 %, con el mismo p95 de unos 658 ms. También supera «El hosting compartido rechaza las conexiones», así que las pruebas visibles parecen ir bien.

«El hosting compartido deja de responder» lo rompe. Cada comprobación del hosting compartido ocupa ahora su hueco más de 20 segundos, los 384 huecos se llenan y las comprobaciones de todos los demás clientes esperan en la cola detrás. Los Checkers están ocupados en torno al 86 % durante la prueba, y el tiempo de comprobación p95 es de unos 23 695 ms, casi cinco veces el límite. No se pierde nada: la cola guardó cada comprobación. Llegan tarde, y comprobaciones tardías son alertas tardías para sitios que nunca se cayeron.

Comprar más Workers no es la respuesta. Sin timeout, el diseño supera el cuelgue solo con unas 17 instancias, y eso cuesta unos 1464 $, por encima del presupuesto. Las mismas 6 instancias con un timeout de llamada de 2000 ms superan todas las pruebas, con un p95 de unos 868 ms durante el cuelgue y los Checkers ocupados en torno al 72 %.

La idea: un servidor caído que te rechaza cuesta un segundo; un servidor caído que nunca responde cuesta lo que estés dispuesto a esperar. Decide cuánto vale una respuesta y deja de esperar ahí.

## Lo que el simulador deja fuera

El simulador trata todos los sitios de los clientes como dos proveedores, así que «el hosting compartido deja de responder» cuelga a la vez todos sus sitios. Los monitores reales también repiten una comprobación fallida desde una segunda ubicación antes de alertar, para que un fallo puntual de red no despierte a un cliente, y reparten las comprobaciones a lo largo del minuto por sitio en lugar de en un solo tic del reloj. Una comprobación que agota el timeout aparece aquí como completada (se guarda el resultado «caído»), que es lo que hace un servicio de disponibilidad. Las llamadas a los sitios no tienen precio.

## Cosas que probar

- Quita el timeout de llamada de la referencia y ejecuta «El hosting compartido deja de responder». Observa la cola y el p95.
- Pon el timeout de llamada en 10 000 ms y vuelve a ejecutar la prueba oculta. Las comprobaciones del hosting compartido terminan ahora a los 10 segundos, los Checkers están ocupados en torno al 79 % y el p95 es de unos 8133 ms: un timeout solo te protege si es corto.
- Quita el timeout y sube las instancias hasta que pase la prueba oculta. Compara el coste con el presupuesto.
