# Subastas en línea

## El producto

Tienes el backend de pujas de un sitio de subastas en línea. Cada tarde terminan miles de subastas, cada una a una hora fijada, y la mayoría de las pujas por un artículo popular llegan en sus últimos segundos. Una puja solo se acepta si supera la puja máxima actual. Todos los que siguen una subasta tienen la página abierta, con una conexión WebSocket a tu sitio, y cada nueva puja máxima se les envía al momento, para que sepan si siguen ganando. Nunca se debe decir a dos pujas que van ganando, y una puja más baja nunca debe sustituir a una más alta.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3000 peticiones/s y 300 000 conexiones abiertas |
| Latencia p95 | 200 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Pujadores conectados | 95 % o más en cada segundo |
| Presupuesto | 1800 $ al mes |

## El tráfico

Hay tres tipos de petición:

- **Pujadores siguiendo una subasta**. 300 000 pujadores mantienen una conexión WebSocket abierta, a través de un edge hasta un gateway de WebSocket, y están conectados desde el principio. Cada uno recibe una nueva puja máxima de media cada 5 segundos, así que el sitio envía 60 000 mensajes por segundo en total. Para un pujador, la latencia es el tiempo que espera una nueva puja máxima en el gateway antes de salir. Un intento de conexión rechazado cuenta como error.
- **Abrir la página de una subasta** (60 % de las peticiones). Un App Server lee la subasta del almacén de datos, a través de una caché si añades una. Hay 500 000 subastas abiertas, y las populares se llevan la mayoría de las visitas (Zipf 1,0).
- **Hacer una puja** (40 %). Un App Server lee del almacén de datos la puja máxima de la subasta y después escribe la nueva puja máxima. El 20 % de las pujas son de una de 50 subastas en sus últimos segundos. Si dos pujas leen la misma puja máxima antes de que ninguna escriba, a los dos pujadores se les dice que van ganando, y la puja más baja puede sobrescribir a la más alta. El simulador lo cuenta como un conflicto.

El p95 cuenta juntas las peticiones y los envíos. Hay muchos más envíos que peticiones, así que una cola de envíos se nota en él enseguida.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde con mucho movimiento**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Los últimos segundos de las grandes subastas**. Tu diseño tiene que superar las dos.
