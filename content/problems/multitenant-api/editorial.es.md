# Solución comentada

## Adónde va la carga

En el pico la API recibe unas 1920 llamadas por segundo de 300 inquilinos, unas 6 por segundo por inquilino, más 60 exportaciones y 20 llamadas del script de sincronización del inquilino grande. El trabajo es pequeño: una llamada ocupa un hueco del App Server durante sus pocos milisegundos y una consulta a la base de datos. Las exportaciones son distintas. Cada una ocupa su hueco los 400 ms que necesita el motor de informes, así que 60 exportaciones por segundo tienen ocupados unos 24 huecos: mucho para el 3 % de las peticiones.

En un día normal, tres instancias de Node.js, 192 huecos, están ocupadas en torno al 35 %. El peligro no es el día normal. Es que todos los inquilinos sacan de los mismos 192 huecos, así que quien toma más deja menos para el resto: un inquilino que manda mucho más que su plan, o una función cuyas peticiones de pronto retienen su hueco diez veces más tiempo.

## El diseño de referencia

Un Load Balancer (AWS ALB) envía el tráfico a un Rate Limiter (Redis token bucket) con limit_rps 50 y burst 100, los números del plan. Sus cubetas se llevan por clave de API, así que cada inquilino tiene su propia asignación: que un inquilino gaste toda la suya no toca la de nadie más. Detrás, tres instancias de App Server Node.js con el bulkhead activado llaman a PostgreSQL y al motor de informes (un microservicio con 2 instancias y un tiempo de servicio de 400 ms). El diseño cuesta unos 665 $ al mes: la base de datos 260 $, los App Servers 210 $, el motor de informes 140 $, el limitador 30 $ y el Load Balancer 25 $. El p95 es de unos 49 ms.

«El script de sincronización de un inquilino se desboca» multiplica por 400 las llamadas del script: unas 8000 llamadas por segundo desde una sola clave de API. El limitador deja pasar 50 por segundo, el plan, y responde al resto con un 429, que el contrato permite. Nada detrás se entera: los App Servers siguen ocupados en torno al 35 %, y el p95 se queda en unos 49 ms sin errores.

«El motor de informes se vuelve lento» suma 3 segundos a cada exportación a partir del segundo 20, durante 30 segundos, en una ejecución de 90 segundos. Como las exportaciones pueden fallar mientras el motor tiene problemas, admite un 1,5 % de errores. Cada exportación ocupa ahora un hueco unos 3,4 s, y 60 por segundo necesitarían unos 204 huecos, más de los 192 que hay. El bulkhead lo impide. Reparte los huecos del App Server a partes iguales entre sus dos dependencias: 96 para la base de datos y 96 para el motor de informes. Cuando los 96 del motor están todos esperando, la siguiente exportación falla al momento en lugar de esperar un hueco. Las llamadas a la base de datos conservan sus 96 huecos. Falla en torno al 0,53 % de las peticiones, todas exportaciones, y el p95 se queda en unos 48 ms.

El límite y el bulkhead protegen cosas distintas, y necesitas los dos. Solo con el limitador, el motor lento hace fallar el 9,1 % de las peticiones. Solo con el bulkhead, el script desbocado hace fallar el 14,1 %, porque sus llamadas van a la misma base de datos que las de todos los demás, así que comparten el mismo pool.

## Por qué falla el primer intento

Un primer intento habitual es el mismo Load Balancer, los App Servers, la base de datos y el motor de informes, sin limitador y sin bulkhead. Cuesta unos 635 $ al mes y supera «Un día normal» con un p95 de unos 48 ms.

Cuando el script de sincronización se desboca, sus 8000 llamadas por segundo caen en los mismos 192 huecos que las de todos los demás. Los App Servers están ocupados al 100 %, sus colas se llenan y descartan peticiones: falla el 14,1 % de todas las peticiones, la mayoría de los 299 inquilinos que no hicieron nada malo, y el p95 llega a unos 221 ms.

Cuando el motor de informes se vuelve lento, las exportaciones retienen su hueco más de 3 segundos cada una y llenan los 192. Las llamadas que nunca tocan el motor esperan detrás y se descartan: falla el 9,1 % de las peticiones y el p95 llega a unos 1396 ms. La API de todos los inquilinos se cae por una función que solo usa el 3 % de las peticiones.

La lección: compartir es lo que hace barato el multiinquilino, así que la capacidad compartida necesita reglas. Un límite por inquilino decide cuánto puede tomar cada inquilino, y un bulkhead decide cuánto puede retener cada dependencia.

## Lo que el simulador deja fuera

Los planes reales son distintos: un inquilino grande suele pagar por un límite más alto que uno pequeño. Aquí el mismo límite se aplica a todas las claves. Los limitadores reales también le dicen al cliente cuándo reintentar (una cabecera Retry-After), y los clientes que se portan bien frenan; aquí el script desbocado nunca lo hace.

## Cosas para probar

- Baja el límite a 5 llamadas por segundo y ejecuta «Un día normal». El inquilino medio manda unas 6, así que las llamadas legítimas reciben ahora 429, y esos sí cuentan como errores.
- Desactiva el bulkhead y pon el call timeout del App Server en 1500 ms. Una exportación lenta se rinde ahora a los 1,5 s, así que todas las exportaciones fallan mientras el motor va lento (en torno al 1,0 % de las peticiones), y en un día normal también expiran las exportaciones más lentas. El bulkhead mantiene el motor sirviendo lo que puede.
- Quita el Rate Limiter y añade instancias de App Server hasta que «El script de sincronización de un inquilino se desboca» pase. Compara el coste con los 30 $ del limitador.
