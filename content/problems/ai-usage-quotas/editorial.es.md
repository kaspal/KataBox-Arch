# Editorial

## Adónde va la carga

Diez llamadas por segundo son poco tráfico para los servidores. Lo primero que se acaba es la cuenta del proveedor: 1 000 000 de tokens por minuto, compartidos por veinte clientes. Una llamada típica son unos 700 tokens de entrada y 150 de salida, unos 850 tokens, así que un día normal gasta unos 10 × 850 × 60 ≈ 510 000 tokens por minuto según las medias, algo más en la práctica porque las llamadas largas suben la media. El límite de peticiones queda lejos: 10 × 60 = 600 de 4000 por minuto.

El plan de cada cliente, 60 000 tokens por minuto, son 1000 tokens por segundo. En un día normal un cliente envía unas 0,5 llamadas por segundo, unos 425 tokens por segundo: muy dentro de su plan.

En la prueba del agente desbocado, el agente de un cliente envía 60 veces su tráfico habitual, unas 30 llamadas por segundo. Con las 9,5 de los otros diecinueve clientes, son unos 39,5 × 850 × 60 ≈ 2 000 000 de tokens por minuto, el doble de la cuenta. El límite del proveedor es un bucket que guarda la cuota de un minuto, así que aguanta más o menos un minuto y luego rechaza lo que llegue, sea del cliente que sea.

Los registros de uso son pequeños, pero cada uno es una escritura aparte en el almacén: unos 100 ms en el Worker y unos 300 ms en el almacén.

## El diseño de referencia

Las aplicaciones de los clientes (Tiempo límite de 30 000 ms, porque una respuesta larga tarda varios segundos) llaman a una API Gateway LiteLLM. La pasarela está conectada a un Limitador de tasa, Token bucket en Redis, con la Cuenta en Tokens (prompt + respuesta), un Límite de 1000 tokens por segundo (los 60 000 por minuto del plan) y una Ráfaga de 15 000 tokens. El limitador guarda un bucket por clave de API. Cada llamada saca de él sus propios tokens de prompt y de respuesta, así que el límite es el plan mismo, no una suposición de cuántas llamadas vale el plan. La Ráfaga son 15 segundos de plan: las llamadas de un cliente normal llegan al azar, y a veces llegan varias largas muy juntas. Con una Ráfaga de 5000, cerca del 0,93 % de las llamadas normales recibe un 429 en un día normal, y la disponibilidad baja del 99,9 %.

Detrás del limitador, un Servidor de aplicaciones Go (2 instancias) llama a una tarjeta de API de Claude, fijada en las 4000 peticiones y 1 000 000 de tokens por minuto de la cuenta, responde al cliente y publica el registro de uso de la llamada en un Stream de Apache Kafka (6 particiones). Un Worker de Celery (2 instancias) consume el Stream y escribe cada registro en un Almacén de datos ClickHouse.

Cuesta unos 98 764 $ al mes, el 76 % del presupuesto. Casi todo son tokens: 97 911 $ de la API de Claude. ClickHouse cuesta 250 $, Kafka 153 $, la pasarela, el Servidor de aplicaciones y el Worker 140 $ cada uno, y el limitador 30 $. Un día normal tiene un p95 de unos 5,9 s desde la llamada hasta el uso registrado, sin errores y sin nada perdido. El Servidor de aplicaciones está ocupado un 25 % del tiempo, el Worker un 27 % y el almacén un 39 %.

"El agente de un cliente llama a la API en bucle" dura 120 segundos, con ese cliente a 60 veces su tráfico. Su bucket deja pasar 1000 tokens por segundo y rechaza el resto, lo que cuenta como éxito. Al modelo le llega el tráfico de los otros diecinueve clientes más, como mucho, 60 000 tokens por minuto del bucle: unos 485 000 + 60 000 ≈ 545 000 tokens por minuto según las medias, muy por debajo de la cuenta. No hay errores y el p95 es de unos 5,6 s.

"El almacén de facturación no responde durante 30 s" para el almacén a los 20 segundos. Esta prueba admite un p95 de 90 s, porque las facturas se hacen a final de mes y un registro que llega tarde no importa; uno perdido, sí. Los clientes no lo notan: el Servidor de aplicaciones publica en Kafka y responde. Las escrituras del Worker fallan, y el Stream guarda cada registro en su log y lo vuelve a intentar hasta que el almacén vuelve. No se pierde nada, no hay errores y el p95 es de unos 47,4 s. Con una Cola de RabbitMQ en lugar del Stream, un registro se rinde tras sus 3 reintentos: se pierden unos 195 registros de uso, llamadas que pagaste y no puedes facturar.

Para el reto de coste no hay objetivo: la búsqueda no encontró nada más barato que la referencia por un margen útil (su mejor prueba costaba el 100 % de ella). Los tokens son el 99 % de la factura, y en un día normal todos los diseños pagan los mismos tokens.

## Por qué falla el primer intento

Un primer intento habitual es el mismo diseño sin el limitador: la pasarela manda las llamadas directamente al Servidor de aplicaciones. Cuesta unos 98 734 $ y supera "Un día normal" y la caída del almacén igual que la referencia.

En la prueba del agente desbocado, nada se interpone entre el bucle y la cuenta. Cuando se gasta la cuota del minuto, el proveedor rechaza llamadas con 429, y los diecinueve clientes que no hicieron nada mal pierden sus llamadas junto con las del agente desbocado. La prueba acaba con un 30,6 % de errores. Los registros de uso de todas las llamadas que sí pasaron se acumulan detrás de las 6 particiones del Stream, así que el p95 desde la llamada hasta el uso registrado también pasa del minuto (unos 94,8 s). La factura también crece: calculada como un mes, esa ejecución cuesta unos 233 298 $, frente a 99 069 $ de la referencia en la misma prueba, y la mayoría de los tokens de más están fuera del plan del cliente.

Un límite de peticiones en vez de tokens no encaja con un plan de tokens. Una Cuenta en Peticiones con un Límite de 1 llamada por segundo y una Ráfaga de 5 rechaza cerca del 0,16 % de las llamadas normales en un día normal (bastan unas pocas llamadas muy juntas), y aun así deja que un cliente con prompts largos gaste más tokens que su plan.

La idea es esta: una cuenta compartida con el proveedor es un recurso compartido, y el proveedor no distingue a tus clientes. Solo tu borde puede hacerlo. Mantén allí a cada cliente dentro de su plan, en la unidad del propio plan, y comprueba que todo el tráfico normal más un cliente en su cuota sigue cabiendo en la cuenta. Luego mide lo que dejas pasar por un camino que guarde cada registro, porque una llamada que no puedes facturar es la factura del proveedor sin tus ingresos.

## Lo que el simulador deja fuera

El Limitador de tasa saca del bucket los tokens de prompt y de respuesta de una llamada en cuanto llega, como si supiera de antemano cuánto medirá la respuesta; una pasarela real cuenta el prompt al principio y ajusta la respuesta después de la llamada. En el simulador una tarjeta de pasarela no puede llamar a un modelo, así que la llamada la hace un Servidor de aplicaciones. El registro de uso se escribe fila a fila; un cargador real agrupa las filas en inserciones más grandes, que un almacén lleva mucho mejor. Los registros duplicados (una escritura que salió bien pero cuya respuesta se perdió, y luego se reintentó) no se simulan; una tabla de facturación real necesita un id único por llamada para quitarlos. La facturación mensual, los niveles de plan y el precio por exceso no se simulan. Los precios son los precios didácticos del registro para la API de Claude (2 $ por millón de tokens de entrada y 10 $ por millón de tokens de salida), y los tokens de una ejecución se cobran como si el pico durara un mes.

## Para probar

- Quita el Limitador de tasa y ejecuta la prueba del agente desbocado. Calcula cuándo se acaba el minuto de tokens de la cuenta con una demanda de unos 2 000 000 de tokens por minuto.
- Pon la Ráfaga del limitador en 5000 y ejecuta "Un día normal". Mira qué llamadas se rechazan.
- Cambia el Stream de Kafka por una Cola de RabbitMQ y ejecuta la caída del almacén. Luego sube los "Reintentos máximos" de la Cola y mira hasta dónde llegas.
