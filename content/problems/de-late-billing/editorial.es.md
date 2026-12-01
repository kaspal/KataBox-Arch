# Editorial

## Adónde va la carga

Todos los números son en tiempo simulado: 1 s equivale a 2 minutos reales, así que una ventana de una hora son 30 s.

En un día normal nada llega tarde. Los eventos de uso llegan al Stream unos 0,1 s después de la llamada, y una ventana espera a su marca de agua (los 5 s predeterminados, 10 minutos reales) antes de cerrarse. Un evento del principio de una hora espera el resto de la hora más la marca de agua hasta su línea de factura, así que el p95 es de unos 33 s, frente a una meta de 50 s. Menos del 0,02 % de los eventos llega tarde, incluso sin ningún retraso permitido.

La prueba oculta va de la tubería, no del tráfico. A los 25 s, cinco minutos antes del final de la primera hora, falla un nodo de Flink, y el trabajo vuelve a los 55 s, una hora después. Los eventos siguen llegando y esperan en el Stream: 2.000 por segundo durante 30 s, unos 60.000, sin perder ninguno. Pero la ventana de la primera hora se cierra a los 35 s, con el trabajo caído. Cuando vuelve, todos los eventos de esa hora que siguen en el Stream llegan a una ventana que ya se ha cerrado.

Lo que les pase depende del Retraso permitido. Con 0 son tardíos y se quedan fuera de la factura: llamadas que la empresa sirvió y nunca cobra.

## El diseño de referencia

Un AWS ALB envía el tráfico a 2 Servidores de aplicaciones Go (el servicio de medición), que publican en un Stream Apache Kafka con 8 Particiones. Un Procesador de streams Apache Flink con las 2 instancias predeterminadas y 4 huecos cada una (8 huecos, uno por partición) lo consume, con Ventana Tumbling, Duración de la ventana 30 s (una hora), el Retraso de la marca de agua predeterminado de 5 s y **un Retraso permitido de 60 s (dos horas reales)**. Está conectado a una Base de datos SQL PostgreSQL para las líneas de factura. Cuesta unos 718 $ al mes: 260 $ de PostgreSQL, 153 $ de Kafka, 140 $ de los Servidores de aplicaciones, 140 $ de Flink y 25 $ del ALB.

En un día normal el procesador está ocupado en torno al 31 % y el tiempo p95 hasta una línea de factura es de unos 33 s, sin eventos tardíos. El retraso permitido no cambia nada en un día normal: ninguna ventana lo espera, y ninguna línea de factura sale más tarde.

Cuando falla el nodo, el atasco espera en el Stream, y cuando el trabajo vuelve el procesador lo va vaciando. La ventana de la primera hora está cerrada, pero sigue aceptando actualizaciones durante 60 s después de cerrarse, hasta los 95 s: cada uno de sus eventos actualiza su línea de factura al llegar. Nada llega tarde, y el p95 se queda en unos 33 s.

¿Cuánto debe durar el retraso permitido? Lo bastante para la caída más larga que prevés, más la puesta al día. Aquí 20 s (40 minutos reales) no bastan: la prueba sigue fallando por eventos tardíos. 30 s pasan. La referencia usa 60 s, para que un reinicio más lento o una puesta al día más larga sigan cayendo dentro.

8 Particiones en vez de las 6 predeterminadas dan a cada uno de los 8 huecos del procesador su propia partición, así que todos trabajan en el atasco tras el reinicio.

Para el reto de coste, un diseño de prueba se queda en el 44 % del coste de la referencia, por debajo del objetivo del 50 %. Mantiene los mismos ajustes de ventana y las 8 Particiones, usa 1 Servidor de aplicaciones y 1 instancia de Flink, y prescinde del balanceador de carga y de la Base de datos SQL, en la que el simulador no escribe. Una tubería real sigue necesitando un sitio donde guardar las líneas de factura.

## Por qué falla el primer intento

El primer intento es el mismo diseño con el Retraso permitido predeterminado de 0. Cuesta los mismos 718 $ y supera "Un día normal": el mismo p95 de 33 s, y menos del 0,02 % de eventos tardíos. En un día normal nada lo distingue de la referencia.

"Falla un nodo del procesador y el trabajo de facturación vuelve una hora después" lo rompe. Todos los eventos de la primera hora que siguen en el Stream cuando se cierra su ventana se quedan fuera de la factura cuando vuelve el trabajo: en torno al 10,4 % de los eventos en ventanas de la prueba llegan tarde, frente a un límite del 0,1 %. Nada se pierde y nada falla; la factura simplemente se queda corta, y la prueba falla por incumplir el SLO.

El arreglo tentador es la marca de agua: esperar más antes de cerrar cada hora. Aquí no funciona. Un Retraso de la marca de agua de 20 s (40 minutos reales) ya lleva el p95 del día normal a unos 48 s, cerca de la meta de 50 s, y sigue perdiendo eventos en la caída. Con 24 s falla el propio día normal, con unos 52 s. Cubrir una caída de una hora con la marca de agua retrasaría una hora la línea de factura de cada cliente, cada hora, para protegerse de un fallo que ocurre unas pocas veces al año. El retraso permitido no cuesta nada hasta que hace falta, y entonces solo esperan los eventos que lo necesitan.

## Lo que el simulador deja fuera

El tiempo se reduce 120 veces, como dice el enunciado; lo que importa son las proporciones entre la ventana, la caída y el retraso. Las escrituras del procesador en la base de datos de facturas no se envían; la actualización de un evento tardío en su línea de factura no se factura ni se cronometra. Mantener una ventana abierta durante su retraso permitido cuesta estado en un procesador real (aquí el estado no crece con él), y un proceso de facturación real también tiene un cierre definitivo a partir del cual las correcciones se convierten en notas de abono. Reprocesar eventos tras un reinicio puede contarlos dos veces si las escrituras de las facturas no son idempotentes; los duplicados no se juzgan en este problema. Tampoco se juzga si los totales son correctos: solo se cuentan los eventos tardíos.

## Cosas que probar

- Pon el Retraso permitido de la referencia en 20 s y ejecuta la prueba oculta, y luego en 30 s.
- En el primer intento, sube el Retraso de la marca de agua a 20 s y luego a 24 s, y mira el p95 del día normal.
- Mueve la caída mentalmente: si el nodo fallara al principio de una hora en vez de cerca de su final, ¿qué ventana estaría en riesgo?
