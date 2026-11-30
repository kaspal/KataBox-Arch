# API SaaS multiinquilino

## El producto

Llevas la API pública de un software para empresas. Unas 300 empresas pagan por él, y cada una conecta sus propios sistemas con una clave de API: sus apps leen y actualizan registros todo el día, y de vez en cuando alguien pide exportar un informe. Todos los inquilinos comparten los mismos servidores y la misma base de datos. Eso hace que el producto sea barato de mantener, pero también significa que un inquilino puede perjudicar a los demás.

Cada plan permite hasta 50 llamadas por segundo por inquilino, con ráfagas de hasta 100. Un inquilino que se pasa de su plan puede recibir un HTTP 429 (demasiadas peticiones): eso está en el contrato y no cuenta como error. Cualquier otro fallo sí cuenta, y un inquilino que se mantiene dentro de su plan espera que todas sus llamadas funcionen.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2000 peticiones/s |
| Inquilinos | 300 |
| Límite del plan por inquilino | 50 llamadas/s, ráfagas de 100 |
| Latencia p95 | 150 ms o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 900 $ al mes |

## El tráfico

- **Una llamada a la API de un inquilino** (96 %). Pasa por componentes de borde, como un Load Balancer, y llega a la API, un App Server, que lee o escribe los registros del inquilino en la base de datos. Las llamadas se reparten entre las claves de API de los 300 inquilinos.
- **Una exportación de informe de un inquilino** (3 %). La API le pide al motor de informes, un servicio aparte, que genere el archivo, y luego registra la exportación en la base de datos. El motor tarda unos 400 ms por exportación. Una exportación que no se puede generar falla, y cuenta como error. Mientras el motor tiene problemas, algunas exportaciones pueden fallar; el resto de la API no.
- **Llamadas del script de sincronización de un inquilino** (1 %). Un inquilino grande ejecuta un script que sincroniza sus registros. En un día normal se mantiene muy por dentro de su plan.

El App Server conserva el hueco de una petición mientras espera a la base de datos o al motor de informes.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El script de sincronización de un inquilino se desboca** y **El motor de informes se vuelve lento**. Tu diseño tiene que superar las tres. Los errores deben quedar por debajo del 0,1 %, salvo las exportaciones que fallen mientras el motor de informes tiene problemas.
