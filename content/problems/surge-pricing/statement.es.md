# Precios dinámicos

## El producto

Llevas los precios de una app de viajes en coche en una gran ciudad, dividida en 3000 zonas pequeñas. Cada zona tiene un multiplicador: cuando muchos pasajeros piden viajes y hay pocos conductores libres, el precio sube, lo que atrae conductores y reparte la demanda. El multiplicador sale del último minuto de demanda en la zona, y un precio de hasta unos 10 segundos de antigüedad sirve.

Cada pasajero que abre la app ve el precio de su zona antes de reservar, así que las consultas de precio son la mayor parte del tráfico, y se concentran: el centro, el aeropuerto y el estadio reciben muchas más que las afueras. Cuando termina un concierto, decenas de miles de personas consultan el precio en las mismas pocas zonas en cuestión de minutos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2500 peticiones/s |
| Latencia p95 | 200 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Eventos perdidos | ninguno |
| Eventos tardíos | 1 % o menos de los eventos con ventana |
| Presupuesto | 750 $ al mes |

## El tráfico

- **Mostrar a un pasajero el precio de su zona** (96 %). La petición puede pasar por un balanceador de carga y llega a tus App Servers, que leen el precio de la zona de una caché usada como almacén, o lo calculan desde la SQL Database. Calcularlo significa contar las peticiones de viaje y los conductores libres de la zona en el último minuto: en SQL esa consulta lee unos 192 KB de filas recientes, y el tiempo de SQL en el simulador crece con los datos que lee una consulta, así que tarda unos 20 ms de mediana en vez de 5 ms. Las 3000 zonas siguen una popularidad Zipf de 1,1.
- **Un pasajero pide un viaje, o un conductor queda libre** (3,5 %). El App Server publica el evento en un stream. Un consumidor (un worker, o un Stream Processor) lo toma del stream y escribe en la caché o en la SQL Database. Su latencia se mide hasta esa escritura (completion). Estos eventos llegan al stream unos 0,3 s después de ocurrir de mediana, 3 s en el p99.
- **Lo mismo, desde un móvil con poca cobertura** (0,5 %). El mismo evento, pero el móvil lo guarda hasta que consigue enviarlo: unos 8 s tarde de mediana, 60 s en el p99.

Un Stream Processor puede contar en ventanas. Una ventana **deslizante** de 60 s con un desplazamiento de 10 s da un recuento fresco de un minuto cada 10 segundos; una ventana **fija** (tumbling) da un recuento por ventana. Los resultados de una ventana salen cuando la ventana termina más el **retraso de la marca de agua** (watermark). Un evento que llega después de que su ventana se cerró todavía la actualiza dentro del **retraso permitido** (allowed lateness); más allá es tardío, y queda fuera del recuento. En una ventana deslizante cada registro cuesta (ventana ÷ desplazamiento) veces el trabajo. Cuando una ventana se cierra, todos sus resultados se escriben a la vez.

No hay servicios externos en este problema.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un viernes por la tarde normal**: el tráfico descrito arriba, en su pico.
- **La red móvil del estadio está saturada**: diez veces los eventos de móviles con poca cobertura. En esta prueba la p95 puede llegar a 30 s, porque una parte mayor del tráfico son eventos medidos hasta el resultado de su ventana.

Hay una prueba oculta más, de la que solo ves el nombre: **Termina un concierto: el triple de consultas de precio**. Tu diseño tiene que superar las tres.
