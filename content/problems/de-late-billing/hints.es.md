## 1

Los eventos de uso llegan a tiempo; el procesador no siempre. Si el trabajo se detiene una hora, ¿dónde esperan los eventos de la hora que estaba en curso, y cuándo se cierra su ventana? ¿Qué le pasa a un evento que llega a su ventana después de eso?

## 2

Hay dos mandos, y cuestan cosas distintas. Un Retraso de la marca de agua más largo mantiene abierta cada ventana más tiempo, así que todas las líneas de factura salen más tarde: una marca de agua lo bastante larga para cubrir una caída de una hora rompe la meta de 50 s en un día normal. El Retraso permitido no cuesta nada en un día normal: una ventana cerrada sigue aceptando actualizaciones durante ese tiempo, y solo esperan los eventos que lo necesitan. Dimensiónalo para la caída más larga que prevés, más el tiempo para ponerse al día.

## 3

Un AWS ALB delante de 2 Servidores de aplicaciones Go que publican en un Stream Apache Kafka con 8 Particiones. Un Procesador de streams Apache Flink con las 2 instancias predeterminadas y 4 huecos cada una lo consume: Ventana Tumbling, Duración de la ventana 30 s, el Retraso de la marca de agua predeterminado de 5 s y un Retraso permitido de 60 s (dos horas reales). Conéctalo a una Base de datos SQL PostgreSQL con una arista Query.
