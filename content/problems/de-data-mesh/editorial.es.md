# Editorial

## Dónde va la carga

Cada uno de los dos dominios grandes carga unos 7,7 lotes y lanza unas 7,7 consultas de panel por segundo. Una carga ocupa un hueco del almacén unos 0,3 s y una consulta unos 0,35 s (300 ms más 0,05 GB a 1 GB/s), así que un dominio grande mantiene ocupados unos 5 de los 8 huecos de una instancia de Snowflake. Marketing, en un día normal, mantiene ocupado menos de uno. Una instancia por dominio, o dos instancias compartidas para toda la empresa, aguantan un día normal.

Las dos pruebas ocultas preguntan qué les hace a los demás un mal día en un dominio.

Cuando un almacén está caído 30 s, falla cada consulta de panel que va a él. En un almacén compartido son los paneles de todos los dominios: la mitad de las peticiones, durante una cuarta parte de la prueba, alrededor del 12,5 %, frente a un límite del 10 %. En el almacén propio de un dominio son solo los paneles de ese dominio: para Pedidos, alrededor del 24 % de las peticiones durante una cuarta parte de la prueba, alrededor del 6 %. Las cargas no fallan en ningún caso: esperan en el Stream y el conector las reintenta.

En el cierre de mes, Marketing lanza unos 3 análisis por minuto, cada uno de 10 GB. Las instancias de un almacén reparten su velocidad de escaneo entre las consultas que corren en ellas, así que una consulta de panel pequeña que llega detrás de un análisis espera a ese escaneo: unos 10 s con una instancia, 5 s con dos. En un almacén compartido esa espera cae sobre los paneles de todos los dominios; en el almacén propio de Marketing, solo sobre los pocos de Marketing.

## El diseño de referencia

Un AWS ALB envía las peticiones de cada dominio a su propio servicio: 2 App Servers Go para Pedidos, 2 Microservicios Generic para Marketing, AWS Lambda para Logística. El Timeout de los clientes es de 60 000 ms, porque un análisis de cierre de mes tarda más que los 5 s por defecto. Cada dominio tiene su propia plataforma:
- un Stream Apache Kafka (6 particiones), en el que su servicio publica cada lote;
- Kafka Connect con una concurrencia de 8, que consume el Stream y carga cada lote;
- un almacén Snowflake con 1 instancia, que el conector carga y el servicio consulta.

No se comparte nada salvo el balanceador de carga.

Cuesta unos 5369 $ al mes: 4380 $ de los tres almacenes Snowflake, 459 $ de los tres Streams Kafka, 210 $ de los tres conectores, 140 $ por el servicio de Pedidos y otros 140 $ por el de Marketing, 25 $ del ALB y 15 $ de Lambda.

En "Un día normal" el p95 es de unos 698 ms, sin errores. Los almacenes de Pedidos y Logística están ocupados en torno al 69 % cada uno, el de Marketing en torno al 5 %. El conector de cada dominio grande está ocupado en torno al 40 %; con su concurrencia por defecto de 4 estaría en torno al 80 % y el p95 subiría a unos 1,1 s, y por eso tiene 8.

"Un almacén de datos cae durante 30 s" tumba el primer almacén del fichero, el de Pedidos, del segundo 30 al 60, en una ejecución de 120 s. Las consultas de panel de Pedidos fallan mientras está caído: alrededor del 5,88 % de las peticiones, por debajo del límite del 10 %. Logística y Marketing no se enteran. Las cargas de Pedidos esperan en su Stream y entran cuando vuelve el almacén, así que no se pierde nada; el p95 de toda la prueba es de unos 16,9 s, por debajo de los 60 s que permite esta prueba.

"Cierre de mes: Marketing analiza un año de campañas" envía unos 3 análisis por minuto al almacén de Marketing durante 180 s. Ese almacén está ocupado en torno al 40 %, y las pocas consultas de panel de Marketing esperan detrás de los escaneos, pero son menos del 2 % de las peticiones. Los almacenes de Pedidos y Logística no ven ningún análisis: el p95 se queda en unos 726 ms, sin errores.

Para el reto de coste, la búsqueda encontró un diseño que pasa todas las pruebas por unos 2555 $ (el 48 % de la referencia). El reto es llegar al 50 % del coste de la referencia: en un data mesh, cada dominio elige sus propios productos.

## Por qué falla el primer intento

Un primer intento habitual es la plataforma central que tiene la empresa: los tres servicios publican en un Stream Kafka (12 particiones), un Kafka Connect (3 instancias) carga un almacén Snowflake con 2 instancias, y los tres servicios lo consultan. Cuesta unos 3603 $ y pasa "Un día normal" con un p95 de unos 645 ms; el almacén está ocupado en torno al 69 %.

"Un almacén de datos cae durante 30 s" se lleva el único almacén. Las consultas de panel de todos los dominios fallan durante 30 s: alrededor del 12,4 % de las peticiones, frente al límite del 10 %. Las cargas sobreviven en el Stream, pero toda la empresa se quedó a ciegas durante la caída.

"Cierre de mes: Marketing analiza un año de campañas" envía los análisis al almacén compartido. Cada escaneo de 10 GB retiene los paneles de los tres dominios, el almacén está ocupado en torno al 95 %, las cargas se acumulan detrás de las consultas, y el p95 llega a unos 34,5 s, frente a 2 s. El trabajo de Marketing atasca a Pedidos y Logística.

Un almacén compartido más grande no arregla las dos cosas. Con 3 instancias (5063 $, más o menos el precio de la referencia) el cierre de mes sigue llegando a un p95 de unos 3,5 s; con 4 (6523 $), unos 2,1 s, y la caída sigue haciendo fallar alrededor del 12,4 % de las peticiones en los dos casos, porque sigue habiendo un solo almacén.

Los almacenes compartidos de repuesto aguantan la caída pero no el cierre de mes. Tres almacenes Snowflake de 1 instancia, cada uno conectado a los tres servicios (5063 $), solo hacen fallar alrededor del 0,31 % de las peticiones en la caída, porque los paneles pasan a los otros dos. En el cierre de mes los análisis se reparten entre los tres, y los paneles de todos los dominios esperan detrás de ellos: un p95 de unos 35,2 s. Dos almacenes compartidos de 2 instancias (6523 $) hacen lo mismo, con un p95 de unos 3,9 s en el cierre de mes.

La idea es esta: una plataforma compartida comparte sus malos días. La capacidad de repuesto puede absorber una caída, pero reparte el trabajo pesado de un dominio entre todos. Dar a cada dominio su propio stream, conector y almacén mantiene los dos tipos de problema dentro del dominio que los causó o los sufrió, y deja que cada dominio dimensione su plataforma para su propia carga.

## Lo que el simulador deja fuera

Un data mesh es sobre todo una decisión de organización: los dominios son dueños de sus productos de datos, los publican con contratos, y un equipo de plataforma de autoservicio pone las herramientas. Nada de eso se simula; solo el aislamiento de la infraestructura. Los dominios reales también leen los productos de datos de los demás (Logística cruzando con Pedidos, por ejemplo), lo que vuelve a acoplarlos; aquí no hay consultas entre dominios. Un almacén compartido real podría aislar cargas de trabajo con almacenes virtuales o colas de recursos separadas sobre el mismo almacenamiento, que se parece mucho a lo que hace aquí el almacén de cada dominio. Los almacenes multiclúster de Snowflake, que añaden clústeres bajo carga, no se modelan. La espera entre reintentos (1 s que se duplica hasta 32 s) es la del simulador. El precio de Kafka Connect es una cifra didáctica.

## Cosas que probar

- Conecta los tres servicios a un solo almacén en la referencia y ejecuta el cierre de mes. ¿Qué paneles se ralentizan?
- Monta el grupo de tres almacenes compartidos y ejecuta las dos pruebas ocultas. ¿Cuál pasa, y por qué?
- Pon el almacén de Marketing el primero del fichero y ejecuta la caída. ¿Cuántas peticiones fallan ahora?
