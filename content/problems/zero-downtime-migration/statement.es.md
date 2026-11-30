# Migración de esquema sin parada

## El producto

Llevas el servicio de pedidos de una tienda online. Sus 120 millones de pedidos viven en un único primario PostgreSQL. El equipo está cambiando el esquema: cada pedido recibe una columna nueva, la región de entrega, por la que filtrará una funcionalidad nueva. La tienda no puede pararse para hacerlo.

La mayor parte de la migración ya está hecha de forma segura. La columna se añadió como anulable, lo que es instantáneo. La aplicación ya la escribe en cada pedido nuevo. Lo que queda es el relleno: calcular la región de cada pedido existente y escribirla, trozo a trozo, en el mismo primario que sirve el tráfico en vivo. El equipo de datos quiere la columna completa antes de lanzar la funcionalidad, lo que deja una noche: 6 horas.

Arrancas el relleno a última hora de la noche, cuando hay poco tráfico. El tráfico de la mañana llega mientras todavía está en marcha.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico en vivo | 1000 peticiones/s de noche, hasta 3000 de día |
| Latencia p95 (peticiones en vivo) | 100 ms o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Plazo del relleno | 360 s de tiempo simulado (6 horas) |
| Presupuesto | 1150 $ al mes |

El tiempo está escalado en este problema: un segundo simulado representa un minuto real.

## El tráfico

- **Cargar un pedido** (70 % del tráfico en vivo). Un App Server lee el pedido de un almacén de datos.
- **Crear o actualizar un pedido** (30 %). Un App Server escribe el pedido en el primario de la base de datos.
- **Rellenar la columna nueva**: un trabajo, que arranca en el segundo 0. Tiene 600 tareas, una por cada trozo de 200 000 pedidos. Una tarjeta de cómputo por lotes ejecuta las tareas, una por ejecutor a la vez. Cada tarea lleva unos 0,05 s de trabajo más los 200 ms de sobrecarga por tarea de la tarjeta, y después hace una escritura en el primario SQL a través de una arista Query desde la tarjeta de lotes. La actualización de un trozo escribe unos 25 MB, y el tiempo de SQL crece con el tamaño de la escritura, así que cada una ocupa un hueco de la base de datos durante unos 2 s. El trabajo termina cuando termina la escritura de su última tarea.

Tu equipo de bases de datos usa un solo tamaño de instancia. Mantén la **concurrencia** de todas las tarjetas SQL en **32** (el doble de sus 16 vCPU): puede ejecutar 32 sentencias a la vez, y las demás esperan en su cola. Todo lo que pasa por el primario comparte esos 32 huecos: las lecturas en vivo, las escrituras en vivo y los trozos del relleno.

En este problema no hay servicios externos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **El relleno en una noche tranquila**: el tráfico en vivo a su ritmo nocturno durante 420 s, con el relleno arrancando en el segundo 0.

Hay una prueba oculta más, de la que solo ves el nombre: **La hora punta de la mañana llega a mitad del relleno**. Las dos pruebas juzgan la p95 y los errores de las peticiones en vivo y el plazo del relleno. Tu diseño tiene que superar las dos.
