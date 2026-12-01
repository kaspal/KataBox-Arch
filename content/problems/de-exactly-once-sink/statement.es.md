# Destino de streaming exactamente una vez

## El producto

Llevas el pipeline de ganancias de los conductores de una empresa de viajes en coche. Cuando termina un viaje, el servicio de viajes escribe un evento "viaje terminado" en un stream de Kafka. Un procesador de streams (Apache Flink) calcula las ganancias del conductor por el viaje (tarifa, comisiones, propina, bonificación) y las escribe en dos sitios:

- la tabla de **saldos de conductores** en PostgreSQL: el total acumulado que cada conductor ve en la app, y la cantidad que el pago semanal envía a su banco. El procesador suma las ganancias del viaje al saldo del conductor;
- el **libro de ganancias**, una tabla Apache Iceberg en el lago, particionada por día: una fila por viaje, que leen finanzas y los informes de impuestos.

El procesador se reinicia de vez en cuando: una caída, un despliegue, un nodo perdido. Cada reinicio vuelve al último checkpoint y procesa otra vez los viajes posteriores. La regla de finanzas es que un viaje cuenta exactamente una vez, en los dos sitios: un viaje sumado dos veces a un saldo es dinero pagado a un conductor que la empresa nunca ganó, y el saldo deja de cuadrar con el libro.

El equipo del libro ya lo ha hecho seguro: sus escrituras llevan el id del viaje como clave. Tu trabajo es el pipeline entero.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 200 viajes terminados/s |
| Tiempo p95 del fin del viaje a las dos escrituras | 30 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Viajes perdidos | ninguno |
| Viajes contados dos veces (en cualquier destino) | ninguno |
| Presupuesto | 2000 $ al mes |

## El tráfico

- **Registrar un viaje terminado** (100 %). El evento puede pasar por un balanceador de carga, llega a tus servidores de aplicación, entra en un Stream y lo procesa un Procesador de streams, que escribe en la Base de datos SQL (el saldo) y después en la Tabla lakehouse (el libro). Se mide hasta que las dos escrituras están hechas. Hay 2 000 000 de conductores.

Cómo se comportan las tarjetas aquí:

- El procesador no usa ventanas (deja **Ventana** en `none`). Un hueco del procesador espera a sus dos escrituras, unos 60 ms por viaje en total, así que un hueco procesa unos 15 viajes por segundo. El procesador necesita suficientes huecos (**Concurrencia por instancia** × **Instancias**), y un Stream entrega un evento por partición a la vez, así que sus **Particiones** limitan los huecos que pueden trabajar. Una instancia del Procesador de streams tiene 4 huecos; más se cobran como una máquina más grande, en proporción.
- Un Procesador de streams guarda su progreso en cada **Intervalo de checkpoint** (60 s por defecto). Cuando lo matan, se reinicia desde su último checkpoint y vuelve a procesar cada viaje posterior, y sus resultados llegan a sus destinos por segunda vez. Un registro está a salvo solo si **cada** almacén de datos en el que escribe el procesador tiene activadas las **Escrituras idempotentes (dedup)**: para el saldo, la actualización se aplica junto con el id del viaje del que viene, y un id de viaje ya aplicado no cambia nada.
- Cuando un consumidor muere, el Stream espera su **Tiempo de sesión** (45 s por defecto) antes de dar las particiones de ese consumidor a otro. Los viajes de esas particiones esperan hasta entonces.
- Los ajustes del libro (Particionado `day`, Datos guardados 2 TB, dedup activado) ya están decididos.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico de arriba, en el pico.

Hay dos pruebas más ocultas, y solo ves sus nombres: **El procesador de ganancias se cae** y **Viernes por la noche: el doble de viajes, y el procesador se cae dos veces**. Tu diseño tiene que pasar las tres.
