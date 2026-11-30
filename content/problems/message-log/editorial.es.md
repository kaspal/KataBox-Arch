# Solución comentada

## El ancho del log

Un evento ocupa su partición desde que un consumidor lo toma hasta que termina su escritura en el libro mayor: los 10 ms de trabajo, la escritura y los saltos entre medias. En una hora normal hay unos 20 eventos en curso en todo momento. El día de cobro, con 2,5 veces el tráfico, hay unos 52.

Dos números limitan eso. El Stream entrega como mucho un evento por partición, así que el número de particiones es un techo duro. Y cada evento en curso necesita un hueco de consumidor. El menor de los dos es el ancho real del log. Los huecos de consumidor por encima del número de particiones nunca reciben un evento; las particiones por encima de los huecos de consumidor nunca se leen.

Una caída añade un tercer número. Cuando los consumidores mueren, los eventos que estaban aplicando no vuelven enseguida: el log los guarda, junto con sus particiones, hasta que vence la sesión de cada consumidor (45 s por defecto). Los consumidores pueden reiniciarse en segundos y aun así encontrarse bloqueada una buena parte del ancho del log.

## El diseño de referencia

Una Producer API en Go (2 instancias, el valor por defecto) añade eventos a un Stream Kafka con 96 particiones, subidas desde las 6 por defecto, y un session timeout de 10 s, bajado desde 45 s. Cuatro tarjetas Worker Celery, Ledger consumer 1 a 4, lo consumen: 3 instancias cada una con los 8 huecos por defecto, 96 huecos en total, uno por partición, y un tiempo de servicio de 10 ms. Escriben en un libro mayor PostgreSQL. El diseño cuesta unos 1393 $ al mes: 840 $ los consumidores, 260 $ PostgreSQL, 153 $ Kafka y 140 $ la API.

96 particiones son casi el doble del pico del día de cobro, unos 52 en curso. En «Una hora normal» y en «Día de cobro» el p95 es de unos 47 ms, y los consumidores están ocupados en torno al 22 % y al 36 %.

«Los consumidores se caen y reinician en el pico del día de cobro» mata a todos los consumidores a los 30 segundos, en plena ráfaga del día de cobro, y los devuelve 5 segundos después. Mientras están caídos no se aplica nada, y unos 12 500 eventos se acumulan en el log. Cuando vuelven, los eventos que tenían al morir siguen ocupando sus particiones hasta que vence el session timeout de 10 segundos, así que durante esos segundos el log es más estrecho de lo que necesita la cola. Después vuelve todo el ancho y la cola se vacía. El p95 es de unos 6,0 s, dentro de los 15 s de la prueba, y no se pierde nada.

Los dos cambios se apoyan. Con el session timeout por defecto de 45 s, las mismas 96 particiones fallan la prueba de caída: las particiones bloqueadas siguen así durante el resto de la ráfaga, y el p95 es de unos 19,4 s. Con un timeout de 10 s, 64 particiones todavía pasan (unos 9,3 s), y con 128 particiones pasa incluso el valor por defecto de 45 s (unos 4,4 s). El ancho y un timeout corto son dos formas de comprar lo mismo: sitio libre para la cola mientras se resuelve una caída. La referencia toma un poco de cada uno. Un session timeout real no puede bajar mucho de 10 s: un consumidor que se pare por una recolección de basura larga o una escritura lenta sería expulsado del grupo y sus particiones se moverían para nada.

Para el reto de coste, un diseño de prueba sale por 903 $, el 65 % de la referencia: los mismos ajustes del Stream con 7 instancias de consumidor en lugar de 12, un solo servidor de API y un libro mayor Aurora PostgreSQL. La referencia mantiene un hueco por partición, así que el pico del día de cobro deja a los consumidores muy por debajo de la mitad de ocupación.

## Por qué falla el primer intento

Un primer intento habitual deja el Stream cerca de sus valores por defecto, con 24 particiones y el session timeout de 45 s, y dos tarjetas de consumidores de 2 instancias cada una: 32 huecos, por unos 833 $. Supera «Una hora normal» con un p95 de unos 50 ms. Sus consumidores marcan un 65 % de ocupación, pero 8 de sus 32 huecos nunca pueden recibir un evento: solo hay 24 particiones.

El día de cobro unos 52 eventos quieren estar en curso y solo caben 24. La cola crece durante toda la ráfaga, y el p95 es de unos 46,5 s.

La caída en el pico es peor. La cola de la ráfaga y la de la caída se suman, las particiones que tenían los consumidores muertos siguen bloqueadas 45 s, y el búfer del log se llena: empieza a rechazar eventos nuevos. Alrededor del 2,2 % de los eventos fallan en la Producer API, y el p95 del resto es de unos 66 s.

Arreglar un solo número no basta:
- Subir solo las particiones a 96 sigue fallando el día de cobro, con un p95 de unos 24,2 s: ahora el techo son los 32 huecos de consumidor, ocupados al 92 %.
- Subir solo los consumidores a 2 tarjetas de 6 instancias, 96 huecos, no cambia nada el día de cobro (unos 46,5 s): 72 de esos huecos esperan una partición que nunca llega, y la factura sube a unos 1393 $.

La idea: en un log particionado, las particiones son el paralelismo. Ponlas por encima de los consumidores que vas a necesitar en tu peor día, da a los consumidores huecos suficientes para usarlas, y mantén el session timeout tan corto como tus consumidores aguanten con seguridad, porque una caída se lleva las particiones que tenía hasta que el timeout diga lo contrario.

## Lo que el simulador deja fuera

El simulador no coloca cada cuenta en una partición concreta. Su log es una sola fila con un techo de un evento en curso por partición, y una caída bloquea las particiones de los eventos que estaban en curso, no todas las particiones que tenía el consumidor muerto. En un log real toda la parte del consumidor muerto se para hasta que el grupo se rebalancea, así que allí una caída cuesta más, y una cuenta muy activa puede convertir una partición en el cuello de botella por muchas que haya. Aquí las particiones de Kafka son gratis; en la vida real cada una cuesta memoria y descriptores de archivo en el broker y hace más lento un rebalanceo, así que miles de particiones no salen gratis. Los consumidores reales también confirman su posición por lotes, así que tras una caída algunos eventos se aplican dos veces: un libro mayor necesita escrituras idempotentes, con el id del evento como clave.

## Cosas que probar

- Devuelve el session timeout de la referencia a 45 s y ejecuta la prueba oculta.
- Baja las particiones a 64 con el timeout de 10 s, luego a 48, y observa el día de cobro.
- Junta las cuatro tarjetas de consumidores en una de 12 instancias. Los huecos son los mismos; compara el p95 del día de cobro y el coste.
