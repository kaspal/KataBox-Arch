# Solución comentada

## Adónde va la carga

Con 500 rps, 400 peticiones por segundo son votos y 100 son lecturas de los totales de una encuesta. El 10 % de los votos, 40 por segundo, viene de solo 300 cuentas de clubes de fans, así que el voto de una misma cuenta llega a menudo dos veces con pocos milisegundos de diferencia. Cuando el presentador dice «vota ahora», el tráfico salta a 15 veces el pico, 7500 rps, durante 20 segundos: 6000 votos por segundo, 600 de ellos de esas 300 cuentas, unas dos copias por cuenta cada segundo.

Así que hay dos preocupaciones distintas. Las copias del voto de una cuenta compiten entre sí al «leer y después escribir», y una comprobación seguida de una escritura que deja pasar a las dos registra un voto doble. Y durante 20 segundos los votos llegan mucho más deprisa de lo que un diseño estable los registra.

## El diseño de referencia

Un AWS ALB envía a los espectadores a la Voting API, 2 instancias Go. La API publica cada voto en una cola RabbitMQ y responde enseguida. 10 Workers Celery con un tiempo de servicio de 5 ms sacan los votos de la cola y los registran en una tabla DynamoDB: una lectura («¿ha votado ya este espectador en esta encuesta?») y después la escritura. La tabla tiene activadas las «Escrituras condicionales (comprobar y escribir en un paso)» y 16 particiones. La Voting API lee los totales de la misma tabla. Cuesta unos 1756 $ al mes: 821 $ de DynamoDB, 700 $ de los Workers, 140 $ de la API, 70 $ de la cola y 25 $ del ALB. En «Una noche con el programa en directo» los votos se registran con un p95 de unos 49 ms, sin errores, y los Workers están ocupados en torno a un 12 %.

La escritura condicional es el voto, escrito como «guarda este voto solo si no hay ningún voto de este espectador en esta encuesta» (una expresión de condición de DynamoDB). Cuando dos copias del voto de una cuenta compiten, puede que las dos lean «todavía no ha votado», pero solo la primera escritura sale bien; la segunda se rechaza y el voto, sencillamente, no se cuenta otra vez.

«El presentador dice "vota ahora"» dura 90 segundos, multiplica el tráfico por 15 a partir del segundo 20 durante 20 segundos, admite un p95 de 30 segundos y ningún conflicto. La Voting API solo publica, así que se queda ocupada en torno a un 11 % y no rechaza nada. Los votos esperan en la cola, y los 80 huecos de los Workers los registran tan deprisa como pueden: el atasco desaparece unos 18 segundos después de que acabe el pico. El p95 queda en unos 15 s, con cerca de un 0,07 % de errores, ningún voto perdido y 0 conflictos.

Los ajustes de los Workers y las particiones van juntos. Registrar un voto es poco trabajo, así que 5 ms en vez de los 100 ms por defecto. 10 instancias dan 80 huecos, que vacían la avalancha muy por dentro del límite de 30 s. DynamoDB tiene 4 particiones por defecto, y una escritura gasta tres veces la capacidad de una lectura: con 4 particiones la tabla no sigue el ritmo de 80 Workers, falla cerca del 6 % de las peticiones y se pierden unos 2173 votos. Con 16 está ocupada en torno a un 20 % durante la prueba. En este modelo de precios didáctico, DynamoDB bajo demanda cobra por petición, no por partición, así que las particiones de más no cuestan nada.

Este problema no tiene reto de coste. El diseño más barato que encontró la búsqueda y que supera las dos pruebas cuesta unos 1476 $, el 84 % de la referencia: la mayor parte de la factura va por voto, elijas lo que elijas.

## Por qué falla el primer intento

Un primer intento habitual tiene el mismo edge y 2 App Servers Go, que leen y escriben directamente en una única PostgreSQL: sin cola y sin escritura condicional. Cuesta unos 425 $ al mes y es Aceptado en «Una noche con el programa en directo», con un p95 de unos 39 ms. Pero ya deja pasar votos dobles: en esa ejecución hay 4 conflictos; esa prueba simplemente no los juzga.

«Vota ahora» lo rompe dos veces. Los App Servers ocupan un hueco mientras esperan las dos llamadas a la base de datos, y 15 veces el tráfico es más de lo que caben en sus 128 huecos: rechazan unas 19 451 peticiones, y falla cerca del 10,5 % de todas. Mientras tanto, las copias de las cuentas de los clubes de fans compiten al leer y después escribir: unos 291 votos dobles. Una capa de App Servers más grande arreglaría los errores, pero ni uno solo de los votos dobles.

La idea es esta: «uno por persona» es una propiedad de la escritura, no del servidor. Solo una escritura condicional por votante y encuesta hace fallar la segunda copia. Desactiva las escrituras condicionales en la referencia y la cola sigue absorbiendo la avalancha, pero vuelven unos 285 votos dobles.

## Lo que el simulador deja fuera

Un almacén de votos real suele guardar los registros por votante aparte de los totales, y un worker suma los votos contados a los totales por lotes. Una única fila contador que actualizara cada voto también haría que los votos esperaran a los bloqueos de fila de los demás; el simulador no cobra nada por esa espera, y no modela los totales por separado.

Aquí la cola nunca entrega un voto a dos Workers. En la vida real, a un Worker que se cae a mitad de un voto se le vuelve a entregar el mensaje, y la escritura condicional es lo que evita que ese reintento cuente dos veces.

## Para probar

- Desactiva «Escrituras condicionales (comprobar y escribir en un paso)» en la referencia y ejecuta «vota ahora». Cuenta los conflictos.
- Devuelve la tabla DynamoDB a 4 particiones y ejecuta «vota ahora» otra vez. Mira de dónde salen los errores.
- Quita la cola para que la Voting API registre los votos ella misma, y ejecuta «vota ahora». ¿Cuántas instancias de App Server hacen falta para que paren los errores?
