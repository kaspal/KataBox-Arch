# Editorial

## A dónde va la carga

Empieza por la demanda de escaneo. En una oleada normal llegan 6 consultas por segundo, cada una escanea 0,2 GB, y la Caché de resultados responde la mitad que repite una consulta reciente: 6 × 0,2 × 0,5 = 0,6 GB/s. Una instancia escanea 1 GB/s, así que una instancia da abasto. A fin de mes la oleada trae 3,5 veces más, 2,1 GB/s: más de lo que pueden escanear dos instancias, así que la cola crece durante toda la oleada. Tres instancias, 3 GB/s, dan abasto con margen.

Eso decide el tamaño, sea cual sea el producto: tres instancias. Ahora la factura. Una oleada dura 30 s, y la siguiente llega 15 minutos después. Un almacén que funciona todo el tiempo paga 30 minutos para trabajar uno. Un almacén que se suspende paga la oleada, más su tiempo de suspensión automática después.

- Tres nodos de Redshift, siempre encendidos: 3 × 396 $ = 1188 $ al mes.
- Tres nodos de ClickHouse, siempre encendidos: 3 × 250 $ = 750 $ al mes.
- Tres instancias de Snowflake, despiertas solo durante las oleadas y el minuto después de cada una: alrededor del 10 % del tiempo, así que unos 443 $ de los 4380 $ que costarían siempre encendidas.

El precio por hora más barato no es la factura más barata. La hora de Snowflake es la más cara de las tres, pero paga más o menos una décima parte de las horas.

## El diseño de referencia

Un Cliente (6 peticiones/s) llama a 2 Servidores de aplicaciones Go, conectados con Query a un Almacén de datos Snowflake con 3 instancias. Todos los ajustes del almacén siguen en sus valores por defecto, incluida la suspensión automática a los 60 s; solo cambia el número de instancias, de 1 a 3, por el fin de mes. Cuesta unos 583 $ al mes: 443 $ del almacén y 140 $ de los Servidores de aplicaciones.

"Una mañana normal: dos oleadas de carga de dashboards" corre con un p95 de unos 508 ms y sin errores. "Cierre de mes: 3,5 veces las consultas en cada oleada" lleva 2,1 GB/s a 3 GB/s de velocidad de escaneo, y el p95 es de unos 584 ms, sin errores. La factura es la misma, unos 583 $, en las dos: las oleadas de fin de mes duran lo mismo, y el almacén duerme lo mismo entre ellas.

¿Por qué 3 instancias y no 4? Con 2, el fin de mes falla (más abajo). Con 4, las dos pruebas pasan por unos 730 $: dentro del presupuesto, pero 3 ya escanean el fin de mes a un 70 % de su velocidad.

¿Por qué dejar la suspensión automática en 60 s? Cada minuto extra despierto tras una oleada se cobra al precio completo de todas las instancias. Con 300 s, el mismo diseño cuesta unos 1751 $; con 600 s, unos 3211 $; con 3600 s nunca se suspende durante la media hora y cuesta unos 4520 $. Menos de 60 s parece más barato en el simulador, pero Snowflake cobra al menos un minuto cada vez que se reanuda, como dice el enunciado.

No hay reto de coste para este problema: el diseño más barato que encontró la búsqueda y que pasa todas las pruebas cuesta el 88 % de la referencia, no menos del 80 % que necesita un reto.

## Por qué falla el primer intento

Un primer intento habitual elige el almacén con el precio mensual más bajo que da abasto en una mañana normal: un nodo de Amazon Redshift, siempre encendido, para que el dashboard nunca espere a que un almacén se despierte. Cuesta unos 536 $ al mes y pasa "Una mañana normal: dos oleadas de carga de dashboards" con un p95 de unos 1079 ms.

"Cierre de mes: 3,5 veces las consultas en cada oleada" lo rompe. La oleada lleva 2,1 GB/s a un nodo que escanea 1 GB/s, así que cada segundo de la oleada suma unos 1,1 GB al atasco, y las consultas de detrás esperan cada vez más. La mayoría pasa el tiempo límite de 5 s del dashboard: en la ejecución medida falló alrededor del 72 % de las consultas de fin de mes, con un p95 de unos 4957 ms (un veredicto de Dropped Requests).

Hacer el almacén siempre encendido lo bastante grande no cabe en el presupuesto. Tres nodos de Redshift pasan el fin de mes (p95 de unos 584 ms) pero cuestan unos 1328 $ al mes; tres nodos de ClickHouse también pasan, por unos 890 $. Los dos pagan cada minuto tranquilo entre oleadas. Dos nodos de ClickHouse cuestan unos 640 $ pero fallan el fin de mes con un p95 de unos 3,8 s; dos instancias de Snowflake fallan igual, por unos 435 $.

## Lo que el simulador deja fuera

Aquí un almacén Snowflake suspendido se despierta gratis y al instante. En realidad reanudarse tarda un segundo o dos, las primeras consultas encuentran vacía la caché local del almacén, y cada reanudación cobra al menos 60 s. La Caché de resultados es una proporción de consultas repetidas que declara el tráfico; en Snowflake vive fuera del almacén y responde las repeticiones incluso mientras el almacén duerme. La factura mensual repite la media hora de la prueba todo el mes, noches y fines de semana incluidos; un almacén real que se suspende ahorra todavía más por la noche, y uno siempre encendido no. Redshift también tiene una opción serverless, cobrada por segundos como Snowflake, y ClickHouse Cloud también puede quedarse en reposo; el registro solo pone precio a los productos que nombra el enunciado. Los precios son las cifras didácticas del registro, no presupuestos reales.

## Cosas que probar

- Pon la suspensión automática de la referencia en 600 s y compara la factura.
- Da a la referencia 2 instancias y ejecuta la prueba oculta: mira cómo crece la cola durante cada oleada de fin de mes.
- Cambia el almacén de la referencia por ClickHouse con 3 instancias: la misma latencia, unos 890 $ al mes.
