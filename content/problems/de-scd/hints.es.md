## 1

Una recarga nocturna es un lote de un día. Fusionar cambios en lotes de un minuto sigue siendo un lote: pregúntate cuánto espera el último cambio de un lote antes de llegar a la dimensión. Después pregúntate qué ve la dimensión cuando el trabajo de fusión se reinicia y vuelve a su último checkpoint.

## 2

Con una ventana tumbling, un cambio espera a que se cierre su ventana más la marca de agua: una ventana de 60 s rompe por sí sola un límite de 30 s. Fusiona cada cambio en cuanto llega (Ventana `none`). Después dimensiona para la importación del CRM: 100 cambios por segundo × 0,3 s son 30 fusiones en curso, así que da al procesador, a las particiones del Stream y al almacén sitio para más que eso. Por último, un cambio repetido no debe abrir una segunda versión: haz que la fusión sea idempotente.

## 3

Mantén el ALB, 2 servidores de aplicación Go y PostgreSQL, con un arco Publish (CDC) a un Stream Apache Kafka de 40 particiones. Usa un Procesador de streams Apache Flink con Ventana `none`, 2 instancias, Concurrencia por instancia 20 e Intervalo de checkpoint de 10 s. Fusiona en un Almacén de datos Amazon Redshift con 5 instancias y "Escrituras idempotentes (dedup)" activadas.
