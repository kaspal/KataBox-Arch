# Servicio de almacenamiento de objetos

## El producto

Tienes el servicio de almacenamiento de objetos propio de tu empresa para una región, como un proveedor de nube tiene S3. Los clientes crean buckets y leen, escriben y consultan objetos por clave mediante una API HTTP. Los bytes viven en nodos de datos. Cada objeto tiene además una fila en un índice de claves: qué bucket y qué clave es, su tamaño y su versión, y qué nodos de datos guardan sus bytes. Cada petición lee o escribe ese índice antes de tocar ningún byte.

Una escritura tiene tres pasos. El front-end reserva la clave en el índice, guarda los bytes en un nodo de datos y después confirma la versión nueva en el índice. Una lectura busca la clave en el índice y después trae los bytes. Una consulta de metadatos (una petición HEAD) solo lee el índice.

Los clientes no reparten su tráfico por igual. A veces un cliente apunta una flota entera de enviadores de logs o de trabajos de copia de seguridad a un solo bucket.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico en un día normal | 6000 peticiones/s |
| Latencia p95 (hasta que empieza la respuesta) | 400 ms o menos |
| Tasa de errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 4800 $ al mes |

## El tráfico

Hay tres tipos de petición. Todos usan las mismas 500 000 000 de claves de objeto; algunos objetos tienen mucho más movimiento que otros (Zipf 0,8).

- **Leer un objeto** (60 %, 3600 por segundo). Pasa por tarjetas de borde opcionales hasta el front-end, que busca la clave en el índice y lee los bytes de un nodo de datos.
- **Escribir un objeto** (30 %, 1800 por segundo). El front-end escribe el índice (reserva la clave), escribe los bytes en un nodo de datos y vuelve a escribir el índice (confirma la versión).
- **Consultar los metadatos de un objeto** (10 %, 600 por segundo). El front-end solo lee el índice.

El índice de claves puede ser una base de datos SQL o NoSQL. Los nodos de datos son tarjetas de almacenamiento de objetos. En este problema no hay servicios externos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Un cliente inunda un solo bucket**. Tu diseño tiene que superar las dos.
