# Agregados de métricas (downsampling)

## El producto

Llevas la monitorización de 10 000 servidores. En cada servidor, un agente recoge métricas de CPU, memoria, disco y peticiones y las envía en un lote cada 10 segundos. Los puntos en bruto van a una base de datos de series temporales, Grafana Mimir, donde los ingenieros de guardia y las reglas de alerta pueden ver cada punto.

Los ingenieros también miran paneles. La mayoría muestran las últimas 6 horas, pero la planificación de capacidad y los informes de SLO usan paneles de los últimos 30 días, y nadie necesita un punto cada 10 segundos en un gráfico de 30 días: con un valor por minuto sobra.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1100 peticiones/s |
| Latencia p95 | 500 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Lotes perdidos | 0 |
| Presupuesto | 1400 $ al mes |

## El tráfico

- **El agente de un servidor envía un lote de puntos** (90 %). El Cliente de los agentes puede pasar por un balanceador de carga y llega a tu Servidor de aplicaciones. El Servidor de aplicaciones escribe el lote en la Base de datos de series temporales él mismo, o lo publica en un Stream. En el segundo caso, un Procesador de streams lo recoge, escribe los puntos en bruto en la Base de datos de series temporales y, cuando está conectado a uno, suma el lote a la fila del agregado de su minuto en una Base de datos SQL o un Almacén NoSQL. Un envío se mide hasta que termina: hasta que los puntos (y el agregado) están escritos.
- **Cargar un panel de 6 horas** (9 %). El Servidor de aplicaciones lee las series del panel de la Base de datos de series temporales o de la tabla de agregados.
- **Cargar un panel de 30 días** (1 %). Lo mismo, sobre 30 días.

Una lectura de la Base de datos de series temporales tarda 1 ms más 2 ms por cada hora de datos que abarca: unos 13 ms para un panel de 6 horas y unos 1,4 s para uno de 30 días, con una cola lenta. Cada instancia ejecuta 64 lecturas o escrituras a la vez; las demás esperan en cola. Una lectura de una tabla de agregados tarda el tiempo habitual del almacén: lee una fila por minuto, ya sumada. Un Stream entrega un lote por partición a la vez, y un Procesador de streams ocupa un hueco (Instancias × Concurrencia por instancia) mientras escribe un lote. Un panel espera hasta 5 s.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Revisión de capacidad: todo el mundo abre los paneles de 30 días**. Tu diseño tiene que superar las dos.
