# Solución comentada

## Adónde va la carga

En un almacén de datos se acaban dos cosas distintas, y los paneles integrados las usan en una mezcla poco habitual.

**Huecos.** Cada consulta ocupa un hueco mientras se ejecuta, y un mosaico pequeño es casi todo sobrecarga: 0,3 s + 0,03 GB ÷ 1 GB/s ≈ 0,33 s cuando escanea, 30 ms cuando lo responde la caché de resultados. En un día normal llegan unos 50 mosaicos pequeños por segundo: 15 escanean (15 × 0,33 ≈ 5 huecos) y 35 se repiten (35 × 0,03 ≈ 1 hueco). El mosaico del comercio más grande tarda unos 0,6 s cuando escanea, medio segundo de un hueco. En total, hay unos 6 o 7 huecos ocupados a la vez. El triple de comercios del año que viene necesita unos 18.

**Velocidad de escaneo.** Las instancias comparten 1 GB por segundo cada una. Un día normal trae 15 × 0,03 = 0,45 GB por segundo de los mosaicos pequeños y 0,5 × 0,3 = 0,15 GB del comercio más grande: 0,6 GB por segundo. El triple de comercios trae unos 1,5 GB por segundo. Cuando la cadena da el panel a sus encargados de tienda, sus mosaicos se multiplican por seis: 0,45 + 0,9 ≈ 1,35 GB por segundo.

Así que los comercios pequeños son un problema de huecos, y el grande es un problema de escaneo. La caché de resultados ayuda en los dos: sin ella, cada mosaico pequeño escanearía y ocuparía su hueco 0,33 s, y el triple de comercios traería 4,5 GB por segundo.

## El diseño de referencia

Los navegadores de los comercios llegan a un AWS ALB y a 2 Servidores de aplicaciones Go, que mandan cada mosaico a un único Almacén de datos Snowflake con 2 instancias, Concurrencia por instancia 32 (64 huecos) y la Caché de resultados activada (la opción por defecto).

Cuesta unos 3085 $ al mes: 2920 $ de Snowflake (1460 $ por instancia), 140 $ de los Servidores de aplicaciones y 25 $ del ALB. Aquí la concurrencia no cuesta nada: el precio va con las instancias.

«Un día normal» tiene un p95 de unos 349 ms, con un 10 % de los huecos ocupados más o menos. «El año que viene: el triple de comercios» tiene un p95 de unos 452 ms con un 32 % de los huecos ocupados. «El comercio más grande da el panel a todos sus encargados de tienda» tiene un p95 de unos 608 ms, que son los propios mosaicos de la cadena: ahora son un 10 % del tráfico, más o menos, y cada uno escanea 0,3 GB. Ninguna prueba tiene errores.

Cada propiedad se gana su sitio:
- **Concurrencia por instancia 32.** Con los 8 por defecto, dos instancias tienen 16 huecos para unas 18 consultas en curso; el año que viene falla con un 43,4 % de errores. Con Concurrencia 16 también se supera (con un 64 % de los huecos ocupados, más o menos); 32 deja margen.
- **2 instancias.** Una instancia con Concurrencia 32 tiene los huecos pero escanea solo 1 GB por segundo: el año que viene falla con un 71,3 % de errores y el despliegue de la cadena con un 42,4 %.
- **Caché de resultados activada.** Sin ella, el mismo almacén supera el día normal (p95 de unos 712 ms) pero falla el año que viene con un 94,8 % de errores y el despliegue con un 91,2 %: cada mosaico repetido vuelve a escanear y a ocupar su hueco.

Tres instancias con la Concurrencia por defecto también superan todas las pruebas, pero cuestan unos 4545 $, por encima del presupuesto de 4200 $: una instancia es la forma cara de comprar huecos.

Para el reto de coste, un diseño de prueba cuesta unos 595 $, el 19 % de la referencia: la misma forma con 2 instancias de ClickHouse (250 $ cada una) con Concurrencia 32 y un Servidor de aplicaciones. En el simulador ClickHouse escanea y hace cola como Snowflake, así que el mismo tamaño pasa a un precio mucho más bajo.

## Por qué falla el primer intento

Un primer intento habitual pone una instancia de Snowflake con sus valores por defecto detrás de los Servidores de aplicaciones: 8 huecos, 1 GB por segundo, caché de resultados activada. Cuesta unos 1625 $ y supera «Un día normal» con un p95 de unos 632 ms, pero sus huecos ya están ocupados un 87 %: 6 o 7 consultas en curso de 8.

El triple de comercios del año que viene necesita unos 18 huecos y 1,5 GB por segundo. Los 8 huecos se llenan, la cola de detrás se llena, y el almacén rechaza el resto; los Servidores de aplicaciones, esperándolo, están ocupados un 99 %. Falla un 69,9 % de los mosaicos, con un p95 cerca del tiempo límite de 5 s.

El despliegue de la cadena lleva 1,35 GB por segundo a una instancia que escanea 1. Cada escaneo espera detrás de los escaneos de 0,3 GB de la cadena, también los mosaicos de los comercios pequeños, y falla un 37,7 % de los mosaicos.

La idea es esta: muchos clientes pequeños en un almacén es un problema de huecos, no de datos. Cuenta las consultas en curso a la vez, deja que la caché de resultados responda las repetidas, compra huecos con concurrencia, y compra velocidad de escaneo con instancias solo cuando los GB por segundo lo pidan.

## Lo que el simulador deja fuera

El Snowflake real reparte la CPU y la memoria de una instancia entre sus consultas en curso: a partir de un punto, más concurrencia hace cada consulta más lenta, y los almacenes multiclúster de Snowflake añaden clústeres cuando las consultas hacen cola. Aquí la Concurrencia por instancia solo limita las consultas que ocupan un hueco, así que es gratis; lo que las frena es la velocidad de escaneo compartida. La caché de resultados se modela con una proporción fija de repeticiones; en la vida real depende del texto exacto de la consulta, del rol del usuario y de que la tabla no haya cambiado desde entonces, y una carga cada hora la invalida, así que la proporción cae justo después de cada carga. Aquí los clientes no están separados: cada mosaico llega al mismo almacén, y filtrar las filas de un comercio (o agrupar las tablas por comercio) está incluido en los 0,03 GB de cada mosaico. Muchas plataformas dan a sus clientes más grandes un almacén propio, para aislarlos y para facturarles su uso; en este problema el simulador no puede llevar a un cliente aparte de los demás. El precio de ClickHouse es un precio didáctico, y el simulador trata sus escaneos como los de Snowflake.

## Cosas que probar

- Vuelve a poner la Concurrencia por instancia en 8 y ejecuta la prueba del año que viene. Luego prueba con 3 instancias y compara el coste.
- Desactiva la Caché de resultados y ejecuta el día normal, y luego la prueba del año que viene.
- Baja a 1 instancia con Concurrencia 32 y ejecuta el despliegue de la cadena.
