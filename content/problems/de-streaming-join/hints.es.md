## 1

Sigue un pago con billetera. La ventana de su pedido se cierra al final de la ventana más 5 s. ¿Cuándo llega el pago, y qué le pasa entonces? Después pregúntate qué te costaría una ventana más larga en frescura y en estado.

## 2

Un pago con billetera llega unos 20 s después de su pedido en la mediana y hasta 180 s en el p99. Una ventana pequeña deja fuera casi todos: da igual mientras las billeteras son el 0,3 % de los eventos, no cuando son 30 veces más. Una ventana lo bastante larga para esperarlos rompe el objetivo de 45 s y guarda en el estado muchos más pedidos abiertos. El retraso permitido deja que un pago tardío actualice una ventana ya cerrada, sin retrasar los demás resultados. Para la capacidad: 5000 eventos por segundo a unos 800 por hueco son unos 6 huecos ocupados, y 3 veces eso durante la venta.

## 3

Mantén el ALB, 2 servidores de aplicación Go y un Stream Apache Kafka con 32 particiones. Usa un Procesador de streams Apache Flink con 8 instancias (32 huecos), Ventana `tumbling`, Duración de la ventana 10 s, Retraso de la marca de agua 5 s, Retraso permitido 300 s y Estado por clave 32 KB, con la Memoria por defecto.
