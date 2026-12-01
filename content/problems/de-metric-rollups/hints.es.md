## 1

Un panel de 30 días leído de los puntos en bruto tarda unos 1,4 s y ocupa todo ese tiempo uno de los 64 huecos de la base de datos. ¿Cuántos huecos mantienen ocupados 11 por segundo? ¿Y qué les pasa a las escrituras de los agentes, que necesitan los mismos huecos, cuando llegan seis veces más?

## 2

Un gráfico de 30 días necesita un valor por minuto, no uno cada 10 segundos. Suma los puntos según llegan, una fila por serie y minuto, y deja que los paneles lean esas filas. Un stream delante de la base de series temporales permite que un procesador escriba las dos cosas: los puntos en bruto y los agregados.

## 3

Conecta el Servidor de aplicaciones para que publique los lotes en Apache Kafka con 16 particiones. Apache Flink con 4 instancias (16 huecos) lo consume y escribe tanto en Grafana Mimir (puntos en bruto) como en PostgreSQL (agregados por minuto). Conecta el Servidor de aplicaciones para que lea los paneles solo de PostgreSQL.
