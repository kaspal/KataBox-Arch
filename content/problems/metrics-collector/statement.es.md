# Recolector de métricas

## El producto

Llevas la plataforma de métricas de un equipo de ingeniería de unos cientos de personas. Un agente en cada uno de 9500 servidores recoge CPU, memoria, número de peticiones y número de errores, y cada 5 segundos envía un lote de muestras a tu recolector. El recolector las guarda en una base de datos de series temporales. Los paneles y las reglas de alerta las leen todo el día. Si faltan muestras, una alerta puede quedarse callada durante un incidente real, así que la plataforma no debe perderlas.

Cada pocos meses pasa el mismo accidente. Un equipo publica un cambio que mete un id de usuario, un id de petición o una URL completa en una etiqueta de una métrica. Cada valor nuevo es una serie nueva, y el número de series se multiplica por diez en segundos. El equipo lo ve en un panel y revierte el cambio, normalmente en unos 20 segundos en el tiempo escalado de este problema.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2000 peticiones/s |
| Latencia p95 | 2 s o menos, desde el envío hasta la base de datos |
| Tasa de errores | 0,1 % o menos |
| Muestras perdidas | ninguna |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1300 $ al mes |

## El tráfico

- **Un agente envía un lote de muestras** (95 %, unos 1900 por segundo). El lote entra por un App Server, la pasarela del recolector. Desde ahí puede pasar por un stream opcional hasta un worker, y termina como una escritura en una base de datos de series temporales. Sin stream, la pasarela hace la escritura ella misma, y el agente la espera. La latencia es el tiempo desde el envío hasta su escritura en la base de datos (finalización). Los lotes cubren 1 500 000 series activas.
- **Un panel o una regla de alerta lee una serie** (5 %, unas 100 por segundo). Un App Server lee 6 horas de una serie de la base de datos de series temporales.

Deja el **límite de series** en su valor por defecto de 1 000 000 por instancia en todas las tarjetas de base de datos de series temporales: es el tamaño de nodo que usa tu equipo. Las series se reparten por igual entre las instancias. Por encima del límite un nodo escribe cuatro veces más lento, y por encima del doble del límite rechaza las escrituras. Un envío rechazado es un error, y un agente descarta un lote que no pudo entregar.

En este problema no hay servicios externos.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.
- **Todos los agentes se reinician y vacían su búfer**: a partir del segundo 20, durante 10 s, los envíos llegan 3 veces más rápido.

Hay una prueba oculta más, de la que solo ves el nombre: **Un despliegue añade una etiqueta con un id de usuario**. En esa, las muestras pueden llegar tarde: se permite una p95 de hasta 60 s. Ningún envío puede fallar y no se puede perder ninguna muestra. Tu diseño tiene que superar las tres.
