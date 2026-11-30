# Registro de paquetes

## El producto

Llevas el registro público de los paquetes de un lenguaje de programación. Cada instalación pregunta al registro qué versiones de un paquete existen y después descarga el tarball de la versión que ha elegido. Los autores publican versiones nuevas todo el día. Un tarball no cambia nunca una vez publicado, pero la lista de versiones de un paquete cambia con cada publicación. Cuando un autor saca un arreglo, la siguiente instalación en cualquier parte del mundo debería verlo en segundos, no cuando caduque una caché en algún sitio.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2000 peticiones/s |
| Lecturas | 99,9 % de las peticiones |
| Latencia p95 | 80 ms o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 4500 $ al mes |

Una consulta de versiones es obsoleta cuando responde con una copia de la lista de versiones más antigua que la última publicación del paquete. En un día de lanzamientos, como mucho el 2 % de las consultas pueden ser obsoletas.

## El tráfico

- **Resolver las versiones de un paquete** (50 %). Los gestores de paquetes llegan a un App Server, la Registry API, normalmente a través de un Load Balancer. El App Server puede mirar antes en una Cache y, si no, lee la lista de versiones en una base de datos SQL. Hay 500 000 paquetes, cada lista de versiones ocupa unos 20 KB, y su popularidad sigue una curva Zipf 1,1: unos cientos de paquetes reciben la mayoría de las instalaciones.
- **Descargar un tarball** (49,9 %). El gestor de paquetes pide el archivo al almacenamiento de objetos, directamente o a través de un componente de borde como una CDN. Hay 2 millones de tarballs, con el mismo tipo de curva de popularidad. Un tarball no cambia nunca.
- **Publicar una versión** (0,1 %). La subida de un autor llega a un App Server, que guarda el tarball en el almacenamiento de objetos, escribe la versión nueva en el primario de la base de datos SQL y puede escribir después la lista de versiones nueva en la Cache. Las publicaciones pueden ir a un App Server propio, la Publish API. Los paquetes populares publican un poco más a menudo que los demás.

El almacenamiento de objetos responde en unos 50 ms de mediana, con una cola lenta. El App Server mantiene su hueco mientras espera sus llamadas.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Día de lanzamientos: una ola de publicaciones**. Tu diseño tiene que superar las dos.
