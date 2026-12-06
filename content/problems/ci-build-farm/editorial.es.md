# Solución comentada

## Adónde va la carga

Aquí el tiempo está reducido: un segundo simulado representa un minuto real, así que un build de unos 5 s es un build real de unos 5 minutos, y el límite de 30 s es el plazo de 30 minutos.

Cuenta huecos de runner. Un build ocupa uno unos 6 s de media (la mediana es 5 s, y la cola lenta sube la media). En una tarde normal llegan 5 builds por segundo, así que hay unos 30 builds corriendo en todo momento: 8 runners de 4 huecos estarían llenos, 12 van holgados.

A las 10 de la mañana llegan cinco veces más builds, durante dos horas (120 s). Eso son unos 150 builds corriendo a la vez, lo que dan 38 runners. La mitad son builds de main: unos 75 huecos, 19 runners, solo para los builds que alguien espera para publicar. Los otros 75 huecos son pull requests que no bloquean a nadie.

Así que la mañana plantea dos preguntas. ¿Cómo pasa el grupo de 12 runners a unos 20 y vuelve, sin pagar 20 todo el día? Y cuando ni siquiera 20 runners pueden compilarlo todo a la vez, ¿qué builds esperan?

## El diseño de referencia

Los webhooks del host de Git llegan a una API de CI de 2 Go App Servers, que publican cada build en una Queue RabbitMQ con "Live before bulk (priority)" activado. Los runners son una sola tarjeta Worker Celery, Build runners: 12 instancias al empezar, "Concurrency per instance" 4 como pide el enunciado, y un tiempo de servicio de 5000 ms, lo que dura un build. Están dentro de un AWS Auto Scaling group con un mínimo de 8, un máximo de 20, el objetivo por defecto del 60 % de ocupación y un retardo de escalado de 5 s, los 5 minutos que tarda en arrancar un runner nuevo.

En «Una tarde normal» el grupo se queda en torno a 15 runners, ocupados en torno al 50 %, y el diseño cuesta unos 1272 $ al mes: 1062 $ de media los runners, 140 $ la API de CI y 70 $ RabbitMQ. El p95 es de unos 10,7 s, que es solo la cola lenta de los propios builds: nada espera.

A las 10 de la mañana el grupo ve sus runners ocupados y añade más, hasta 20, y los devuelve cuando acaba la mañana. Promediado sobre la prueba de diez horas, los runners cuestan 1307 $ y el diseño unos 1517 $, el 84 % del presupuesto. Los runners están ocupados en torno al 69 %. El p95 es de unos 10,9 s: los builds de main apenas van más lentos que por la tarde.

Eso es la prioridad trabajando. 20 runners tienen 80 huecos, y los builds de main necesitan unos 75 durante la mañana. Cada build de main pasa por delante de todas las pull requests en cola, así que solo espera al siguiente hueco libre. Las pull requests se llevan lo que sobra, y son ellas las que esperan: si también las mides hasta que terminan, su p95 esa mañana es de más de un minuto, más de una hora en tiempo real. Ese es el compromiso que hace este presupuesto, y el enunciado lo permite. El build que bloquea una publicación va primero; el build por el que siente curiosidad un desarrollador va cuando hay sitio.

El mínimo de 8 deja que el grupo baje de los 12 con los que empieza cuando hay pocos builds, y el máximo de 20 es lo que mantiene la mañana dentro del presupuesto. Con un máximo de 14 los builds de main ya no caben solos, y el p95 esa mañana es de unos 35,2 s.

No hay reto de coste para este problema: la búsqueda no encontró ningún diseño que pase por debajo del 80 % del coste de la referencia.

## Por qué falla el primer intento

Un primer intento habitual es la misma API y la misma cola con un grupo fijo dimensionado para la tarde: 12 runners, sin autoescalado y con una cola normal, en orden de llegada. Cuesta unos 1050 $ y supera «Una tarde normal» con el mismo p95 de unos 10,7 s, con sus runners ocupados en torno al 60 %.

A las 10 de la mañana sus 48 huecos se enfrentan a unos 150 builds de trabajo. La cola crece durante las dos horas enteras, y cada build de main nuevo se pone al final, detrás de todas las pull requests que ya esperan. Los runners están ocupados en torno al 96 % durante la prueba, y el p95 es de unos 240 s: los builds de main terminan unas cuatro horas después del merge, ocho veces el plazo. Nada se pierde ni falla. Los builds simplemente llegan tarde, y nadie puede publicar hasta que terminen.

Cada mitad del arreglo por separado no basta:
- La prioridad con los 12 runners fijos sigue fallando, con un p95 de unos 57,8 s: los builds de main por sí solos necesitan más huecos de los que tienen 12 runners.
- El Auto Scaling group de la referencia sin prioridad también falla, con un p95 de más de un minuto: 20 runners no pueden compilar además todas las pull requests, y los builds de main esperan detrás de ellas. Sin prioridad, el grupo necesita un máximo de unos 32 runners para pasar, y entonces la mañana cuesta unos 1841 $, por encima del presupuesto.

Un grupo fijo de 16 runners con prioridad sí pasa, con un p95 de unos 19,4 s por la mañana y 1330 $ al mes. Pero paga 16 runners todas las horas, también las tranquilas; el Auto Scaling group paga lo que necesita cada hora, y en un día real, con noches y fines de semana, la mayoría de las horas son tranquilas.

## Lo que el simulador deja fuera

El tiempo está escalado, y también las comprobaciones del Auto Scaling group: ocurren cada 5 segundos simulados, que representan cada 5 minutos. Los sistemas de CI reales también cachean dependencias y resultados de compilación para que un build se salte trabajo que ya hizo, cancelan el build de una pull request cuando un push más nuevo lo reemplaza y reparten una batería de tests lenta entre varios runners; todo eso reduce la mañana. Aquí las máquinas runner se cobran a precio fijo por instancia y mes, promediado sobre la prueba; las reales se cobran por minuto, lo que hace aún más barato un grupo que encoge por la noche.

## Para probar

- Desactiva "Live before bulk (priority)" en la referencia y ejecuta la prueba oculta. Luego sube el máximo hasta que pase, y compara el coste con el presupuesto.
- Baja el máximo a 14 y observa cómo los builds de main empiezan a esperar.
- Sustituye el Auto Scaling group por un grupo fijo, y busca el grupo más pequeño que pasa con la prioridad activada y con ella desactivada.
