# Servicio de claves de API

## El producto

Llevas la comprobación de claves detrás de una plataforma de API pública. Cada llamada de un cliente lleva una clave de API, y los gateways de la plataforma preguntan a este servicio si la clave es válida y a qué cuenta pertenece antes de hacer nada más. La respuesta está en el camino de todas las peticiones, así que tiene que ser rápida. Cuando un cliente revoca una clave, porque se ha filtrado o porque la rota, la clave vieja tiene que dejar de funcionar en segundos. Una clave que sigue funcionando unos minutos después de revocarla es un agujero de seguridad.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 15 000 peticiones/s |
| Lecturas | 99,9 % de las peticiones |
| Latencia p95 | 40 ms o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1200 $ al mes |
| Comprobaciones obsoletas | 3 % o menos |

Una comprobación es obsoleta cuando responde con una copia de la clave más antigua que su última revocación o rotación.

## El tráfico

Los dos tipos de petición vienen de los gateways y pasan por un componente de borde, como un Load Balancer, hasta un App Server, la Key check API.

- **Comprobar una clave de API** (99,9 %). El App Server puede mirar antes en una Cache y, si no, lee la clave en el almacén de datos. Hay 200 000 claves activas de 1 KB cada una, y su uso sigue una curva Zipf 1,1: unos pocos clientes grandes hacen la mayoría de las llamadas.
- **Revocar o rotar una clave** (0,1 %). El App Server escribe el cambio en el primario de la base de datos. Las revocaciones se reparten entre todas las claves, solo un poco más a menudo en las más usadas.

El App Server mantiene su hueco mientras espera a la Cache y a la base de datos, así que una base de datos lenta ocupa sus huecos durante más tiempo.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **El lanzamiento de un cliente triplica el tráfico** y **Una filtración: todos rotan sus claves**. Tu diseño tiene que superar las tres.
