## 1

El libro está a salvo. Sigue un viaje que el procesador trató unos segundos antes de caerse: después del reinicio, ¿qué vuelve a hacer con ese viaje, y qué ve cada una de las dos tablas?

## 2

Un reinicio repite en los dos destinos cada viaje posterior al último checkpoint. El libro descarta la repetición porque lleva el id del viaje como clave; el saldo vuelve a sumar las ganancias. Un checkpoint más corto solo hace que se pague de más a menos conductores, nunca a ninguno. El saldo tiene que recordar qué viajes ha aplicado. Después la capacidad: 200 viajes por segundo a unos 15 por hueco son unos 14 huecos ocupados, el doble el viernes por la noche, y una caída deja una cola encima; y las particiones de un consumidor muerto esperan su Tiempo de sesión.

## 3

Mantén el ALB y 2 servidores de aplicación Go. Usa un Stream Apache Kafka con 48 particiones y un Tiempo de sesión de 10 s, y un Procesador de streams Apache Flink con 12 instancias (48 huecos) y un Intervalo de checkpoint de 10 s. Activa las "Escrituras idempotentes (dedup)" en los saldos de PostgreSQL además de en el libro Iceberg.
