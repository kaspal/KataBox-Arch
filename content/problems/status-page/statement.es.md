# Página de estado

## El producto

Tienes un producto SaaS y vas a añadirle una página de estado pública. Muestra si cada parte del producto funciona, y las notas que publica tu equipo durante un incidente. En un día tranquilo pocos la miran. Cuando el producto falla, la mira todo el mundo: clientes, agentes de soporte y periodistas la abren a la vez, y no paran de recargarla.

Los monitores que vigilan los componentes del producto envían sus resultados a la página de estado todo el tiempo. La página solo sirve si sigue funcionando, y sigue aceptando esos resultados, mientras el propio producto está caído.

El producto guarda sus datos en un único clúster de PostgreSQL. En este problema, cualquier tarjeta de base de datos SQL que coloques es ese clúster: la empresa tiene uno para todo.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 400 peticiones/s en un día tranquilo |
| Visitas a la página | 99 % de las peticiones |
| Latencia p95 | 100 ms o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1600 $ al mes |

## El tráfico

- **Consultar la página de estado** (99 %). Hay 200 páginas: la principal, una por componente y las de los incidentes recientes. La principal se lleva la mayoría de las visitas (una popularidad Zipf de 1,2). Estas respuestas se pueden cachear, así que una CDN puede servirlas. En un fallo de caché, la petición va a un App Server, que puede leer una caché y después lee un almacén de datos.
- **Un monitor informa del estado de un componente** (1 %, unas 4 por segundo). Un App Server escribe el resultado en un almacén de datos.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día tranquilo**: el tráfico descrito arriba, en su pico.
- **Se corre la voz de una lentitud**: a partir del segundo 20, durante 30 s, todo el tráfico es 20 veces mayor.

Hay una prueba oculta más, de la que solo ves el nombre: **Cae la base de datos del producto**. Tu diseño tiene que superar las tres.
