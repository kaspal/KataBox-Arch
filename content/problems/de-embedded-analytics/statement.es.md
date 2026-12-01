# Analítica integrada por cliente

## El producto

Tu plataforma aloja las tiendas en línea de unos 4000 comercios. Las páginas de administración de cada comercio incluyen un panel de analítica: ventas por día, productos más vendidos, de dónde vienen las visitas. El panel es una cuadrícula de mosaicos, y cada mosaico es una consulta contra tu almacén Snowflake, filtrada a los datos de ese comercio.

Las tablas se recargan una vez por hora, así que entre cargas un mosaico hace la misma pregunta y obtiene la misma respuesta. La mayoría de los comercios tiene a varias personas mirando el mismo panel, y lo recargan a menudo: un 70 % de las consultas de mosaicos repite una que ya se ejecutó desde la última carga. La caché de resultados de Snowflake puede responderlas sin escanear nada.

La mayoría de los comercios son pequeños. Uno no lo es: una cadena con cientos de tiendas, cuyos mosaicos leen diez veces más datos que los de cualquier otro.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 51 consultas de mosaico/s |
| Latencia p95 | 1,5 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 4200 $ al mes |

## El tráfico

- **Cargar un mosaico del panel de un comercio pequeño** (unos 50 por segundo). El navegador del comercio llama a tu Servidor de aplicaciones, que manda la consulta del mosaico a un Almacén de datos. Un mosaico lee 0,03 GB; un 70 % repite una consulta anterior.
- **Cargar un mosaico del panel del comercio más grande** (más o menos 1 por segundo). El mismo camino. Un mosaico lee 0,3 GB; la mitad repite una consulta anterior.

El tiempo de una consulta en el almacén es su Sobrecarga por consulta (300 ms) + los datos que escanea ÷ su Velocidad de escaneo por consulta (1 GB/s). Con la Caché de resultados activada, una consulta repetida se responde en una décima parte de la sobrecarga, 30 ms, y no escanea nada. Mientras se ejecuta, cada consulta ocupa uno de los huecos del almacén (Instancias × Concurrencia por instancia); las demás esperan en cola, y una cola llena rechaza las nuevas. Las instancias comparten su velocidad de escaneo: dos instancias escanean 2 GB por segundo entre las dos, y una consulta sola nunca escanea más rápido que el 1 GB/s de una instancia. Un mosaico espera hasta 5 s (el Tiempo límite por defecto del Cliente); pasado ese tiempo, muestra un error.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El año que viene: el triple de comercios** y **El comercio más grande da el panel a todos sus encargados de tienda**. Tu diseño tiene que superar las tres.
