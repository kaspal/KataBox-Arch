# Editorial

## Adónde va la carga

9500 agentes envían un lote cada 5 segundos: unas 1900 escrituras por segundo, más unas 100 lecturas de paneles y alertas. Es poco para una base de datos de series temporales. Un nodo de Mimir escribe mucho más que eso, y en un día normal la base de datos está ocupada en torno a un 2 %. El rendimiento no es el problema.

Las series sí lo son. 1 500 000 series activas necesitan dos nodos para quedar por debajo del límite de 1 000 000 cada uno. Cuando un despliegue mete un id de usuario en una etiqueta, las series pasan a 15 000 000. En dos nodos son 7 500 000 cada uno, casi cuatro veces los 2 000 000 a partir de los que un nodo rechaza escrituras. Para que cada nodo quede por debajo del doble de su límite harían falta 8 nodos, unos 1472 $ al mes solo para la base de datos, más que todo el presupuesto. Y el accidente dura unos 20 segundos.

Así que la pregunta no es cómo hacer que la base de datos aguante la explosión. Es dónde esperan las muestras mientras la base de datos las rechaza.

## El diseño de referencia

Los agentes lo envían todo a un NGINX Load Balancer y a un Go App Server, la pasarela del recolector, con sus 2 instancias por defecto. La pasarela publica cada envío en un Apache Kafka Stream con 96 particiones y responde al agente en el acto. Cuatro Celery Workers, los escritores de la TSDB, consumen el stream y escriben en una base de datos de series temporales Grafana Mimir con 2 instancias. La pasarela también sirve las lecturas de los paneles directamente desde la base de datos.

Cuesta unos 966 $ al mes: 368 $ la base de datos, 280 $ los escritores, 153 $ Kafka, 140 $ la pasarela y 25 $ el Load Balancer. Un día normal tiene una p95 de unos 29 ms desde el envío hasta la base de datos, y los escritores están ocupados en torno a un 26 %.

"Todos los agentes se reinician y vacían su búfer" envía 3 veces los envíos durante 10 segundos. Los escritores suben a un 34 % de ocupación y la p95 se queda en unos 29 ms.

"Un despliegue añade una etiqueta con un id de usuario" multiplica las series por 10 a partir del segundo 15, durante 20 s. Los dos nodos de la base de datos rechazan todas las escrituras durante esos 20 segundos. Los agentes no notan nada: la pasarela solo publica. Cada registro fallido se queda en su partición y se reintenta con una espera creciente, y los registros de detrás esperan en Kafka. Cuando se revierte el cambio, los reintentos entran y los escritores vacían el atasco. Nada falla y nada se pierde. Las muestras de la explosión llegan tarde: la p95 de la prueba es de unos 31 s, por debajo de los 60 s que permite, y los escritores están ocupados en torno a un 55 % durante la prueba mientras se ponen al día.

Props cambiadas respecto a sus valores por defecto:
- **Particiones del stream 96** (por defecto 6). Un stream entrega un registro por partición a la vez. Con 6 particiones solo se escriben 6 envíos a la vez, unos 900 por segundo: un día normal ya acumula atasco, con una p95 de unos 55,5 s.
- **Escritores: 4 instancias, concurrencia 16, tiempo de servicio 5 ms** (por defecto 2, 8 y 100 ms). Decodificar un lote y reenviarlo lleva unos pocos milisegundos, no una tarea de 100 ms. 64 huecos permiten a los escritores vaciar la ráfaga del reinicio y el atasco tras la reversión. Con concurrencia 8 la ráfaga del reinicio se acumula en Kafka, y esa prueba falla con una p95 de unos 5,0 s.
- **Instancias de la base de datos 2** (por defecto 1). 1 500 000 series en un nodo superan su límite todos los días, y sus escrituras van cuatro veces más lentas. Dos nodos dejan a cada uno por debajo del límite.

Para el reto de coste, un diseño de prueba cuesta 642 $, el 66 % de la referencia. Mantiene el stream pero usa una instancia de pasarela, tres instancias de escritores y un solo nodo de base de datos. En estas pruebas un nodo por encima de su límite de series todavía escribe lo bastante rápido, porque a la base de datos le sobra rendimiento de escritura; lo que pierde es el margen de trabajar por debajo del límite todos los días.

## Por qué falla el primer intento

El primer intento obvio hace que la pasarela escriba cada envío directamente en la misma base de datos Mimir de dos nodos: sin stream y sin escritores. Cuesta unos 533 $ y supera las dos pruebas visibles, con una p95 de unos 22 ms.

Entonces llega la explosión de etiquetas. Cada nodo tiene 7 500 000 series y rechaza todas las escrituras. La pasarela le pasa el rechazo al agente, y el agente descarta el lote: falla en torno al 31,5 % de todas las peticiones de la prueba, todos los envíos durante 20 segundos. Los paneles siguen funcionando, pero muestran un hueco de 20 segundos en cada métrica, justo cuando alguien intenta entender qué hizo el despliegue.

Una base de datos más grande es la otra salida, y no cabe. El mismo diseño directo con 8 nodos de base de datos supera las tres pruebas, por unos 1637 $ al mes, por encima del presupuesto de 1300 $.

La idea es esta: una explosión de cardinalidad no es cuestión de si pasará sino de cuándo, y ninguna base de datos asequible la absorbe. Un stream entre el recolector y la base de datos convierte una escritura rechazada en una escritura tardía. Los agentes nunca esperan a la base de datos, y las muestras se escriben en cuanto se revierte la etiqueta mala.

## Lo que el simulador deja fuera

Los recolectores reales también defienden la base de datos directamente: límites de series por inquilino, reglas de reetiquetado que quitan una etiqueta mala en la pasarela y alertas sobre el número de series. Los agentes reales también guardan y reintentan durante un rato antes de descartar un lote. Aquí un lote es una escritura, y sus muestras no se cuentan una a una. La prueba revierte el despliegue a los 20 s; en la vida real eso lleva minutos, y la retención del stream (horas) es lo que hace segura la espera. Las reglas de alerta que leen durante el atasco ven huecos hasta que se vacía; el simulador no lo mide.

## Cosas que probar

- Quita el stream de la referencia y conecta la pasarela a la base de datos. Ejecuta la prueba oculta y compara los errores con las muestras tardías.
- Pon la base de datos a 8 instancias en el diseño ingenuo. Supera todas las pruebas; mira el coste.
- Baja los escritores a concurrencia 8 y ejecuta la ráfaga del reinicio. Mira cómo se acumula el atasco en Kafka.
