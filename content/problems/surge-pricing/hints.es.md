## 1

Cada consulta de precio que calcula el multiplicador ocupa una conexión de la base de datos durante unos 20 ms. ¿Cuántas conexiones están ocupadas con 2400 consultas por segundo, y con el triple? Ahora cuenta cuántas respuestas distintas hay de verdad: 3000 zonas, y cada una cambia como mucho cada pocos segundos.

## 2

Calcula el multiplicador de cada zona una vez, donde llegan los eventos, no una vez por pasajero. Un Stream Processor con una ventana deslizante cuenta el último minuto de demanda por zona y escribe el resultado en cada desplazamiento; los App Servers solo lo leen de una caché. Después dimensiona el retraso permitido de la ventana para los móviles que envían sus eventos hasta un minuto tarde.

## 3

Detrás de un AWS ALB, 2 Go App Servers leen los precios de una Dragonfly Cache y publican los eventos en un Apache Kafka Stream. Un Apache Flink Stream Processor consume el stream con una ventana deslizante (60 s, desplazamiento de 10 s, watermark de 5 s) y un retraso permitido de 60 s, y escribe los resultados en la Dragonfly Cache.
