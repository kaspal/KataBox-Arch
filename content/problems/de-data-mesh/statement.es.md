# Data mesh entre dominios

## El producto

Tu empresa tiene tres dominios de negocio, y cada uno es dueño de sus datos: Pedidos, Logística y Marketing. Cada dominio carga sus propios eventos (pedidos realizados, paquetes escaneados, clics en campañas) y tiene sus propios paneles sobre ellos. Hoy los tres comparten una plataforma de datos central: un Stream, un cargador, un Almacén de datos, que lleva un equipo central que se ha convertido en el cuello de botella de todos.

La empresa está pasando a un data mesh: cada dominio lleva sus datos como un producto, sobre infraestructura propia. Tú diseñas la plataforma. Hay dos cosas del trimestre pasado que no deben repetirse: cuando el almacén central cayó por mantenimiento, se pararon todos los paneles de la empresa; y en el cierre de mes, cuando los analistas de Marketing lanzaron sus análisis de campañas de todo un año, los paneles de Pedidos y Logística se arrastraron durante una hora.

Pedidos y Logística son dominios grandes. Marketing es pequeño, salvo en el cierre de mes.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico en el pico | 32 peticiones/s: Pedidos y Logística cargan cada uno unos 7,7 lotes y lanzan unas 7,7 consultas de panel por segundo; Marketing, unos 0,56 de cada |
| Latencia p95 (consultas de panel, y cargas hasta completar) | 2000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Mientras un almacén de datos está caído 30 s | errores hasta el 10 % de las peticiones de la prueba, disponibilidad del 90 % o más, p95 hasta 60 s |
| Cargas perdidas | 0 |
| Presupuesto | 7000 $ al mes |

## El tráfico

Las peticiones de cada dominio pasan por su propio servicio. La petición puede pasar por un balanceador de carga y llega a:
- **Pedidos**: el servicio de Pedidos, tarjetas App Server;
- **Logística**: el servicio de Logística, tarjetas Serverless;
- **Marketing**: el servicio de Marketing, tarjetas Microservicio.

Para cada dominio:
- **Cargar un lote de eventos** (Pedidos y Logística un 24,1 % cada uno, Marketing un 1,75 %). El servicio publica el lote en un Stream y responde. Un consumidor del Stream (un Conector de datos como Kafka Connect) lo carga en un Almacén de datos. Esta latencia se mide hasta completar: desde que se envía el lote hasta que está en el almacén. Hay 1 000 000 de claves de lote, todas más o menos igual de probables.
- **Lanzar una consulta de panel** (Pedidos y Logística un 24,1 % cada uno, Marketing un 1,75 %). El servicio lanza una consulta en un Almacén de datos que escanea unos 0,05 GB.
- **Marketing: lanzar un análisis de cierre de mes sobre un año de campañas** (0,05 %, y ninguno en un día normal). El servicio de Marketing lanza una consulta que escanea unos 10 GB.

El Almacén de datos es Snowflake. Una carga tarda unos 300 ms de mediana. Una consulta pasa unos 300 ms antes de leer ningún dato, más su escaneo: una instancia escanea 1 GB/s en total, repartido entre las consultas que corren en ella, así que una consulta también espera a los escaneos que tiene delante. Un análisis de cierre de mes, él solo, mantiene ocupado el escaneo de una instancia unos 10 s. Una instancia ejecuta 8 consultas o cargas a la vez; deja la **Concurrencia por instancia en 8** y añade instancias para tener más. Snowflake cobra una instancia por cada segundo que está ocupada, más su tiempo de Suspensión automática, así que un almacén que se usa todo el día cuesta el mes entero (1460 $ por instancia).

Un Stream entrega un registro por partición a la vez, y un hueco del conector retiene un lote hasta que está cargado. Cuando un almacén está caído, una carga falla enseguida; el conector lo vuelve a intentar más tarde (1 s, luego 2, 4, hasta 32 s entre intentos), y el Stream guarda el lote hasta que entra. Una consulta de panel en un almacén caído falla.

Los clientes esperan hasta 60 s una respuesta (su Timeout es de 60 000 ms), porque un análisis de cierre de mes tarda un rato.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico, sin análisis de cierre de mes.

Hay dos pruebas más ocultas, y solo ves sus nombres: **Un almacén de datos cae durante 30 s** (dura 120 s; la primera tarjeta de Almacén de datos de tu diseño cae en el segundo 30) y **Cierre de mes: Marketing analiza un año de campañas** (dura 180 s). Tu diseño tiene que pasar las tres.
