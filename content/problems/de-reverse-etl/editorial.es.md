# Editorial

## Adónde va la carga

El trabajo es pequeño: 4 lotes por segundo, cada uno una lectura del almacén de unos 300 ms y una llamada al CRM de unos 250 ms. Un hueco del conector retiene un lote unos 0,75 s en total, así que un hueco envía unas 1,3 llamadas por segundo, y 4 lotes por segundo mantienen ocupados unos 3 huecos.

El límite no es tuyo. El CRM acepta 10 llamadas por segundo de tu cuenta y rechaza el resto con un 429. En un día normal eso nunca importa: solo envías 4. Importa cuando el Planificador publica más rápido de lo que el CRM acepta. Durante un recálculo publica 16 lotes por segundo durante 30 s, 480 lotes en total, y la pregunta es quién absorbe la diferencia.

Un conector que sigue el ritmo del Planificador pasa la diferencia directamente al CRM. Un conector con un número fijo de huecos no puede enviar más rápido de lo que sus huecos permiten, así que la diferencia espera en la Cola, y una Cola está hecha para eso.

## El diseño de referencia

Un Planificador Airflow publica los lotes en una Cola Amazon SQS. Un Conector de datos Kafka Connect con 1 instancia y una Concurrencia por instancia de 6 la consume, lee cada lote de un Almacén de datos Snowflake y llama al CRM. La Cola está conectada con Publish a una Cola de mensajes fallidos. Cuesta unos 1.539 $ al mes: 1.436 $ de Snowflake (la sincronización lo lee cada segundo, así que nunca se suspende), 70 $ del conector, 20 $ del Planificador y 13 $ de SQS.

**La Concurrencia de 6 (la predeterminada es 4) es el freno.** Seis huecos de unos 0,75 s cada uno envían como mucho unas 8 llamadas por segundo, por debajo de las 10 del CRM incluso con la Cola llena. En un día normal el conector está ocupado en torno al 50 % y un lote llega al CRM en unos 1,5 s en el p95. Durante el recálculo el conector está ocupado en torno al 82 % a lo largo de la prueba, la Cola guarda lo que aún no puede enviar y el atasco se vacía cuando termina el recálculo: el p95 es de unos 29 s frente al límite de 60 s, sin nada perdido y nada en la cola de fallidos.

El número de huecos tiene una ventana. Con los 4 huecos predeterminados (unas 5 llamadas por segundo), el freno es demasiado fuerte: el atasco del recálculo tarda demasiado en vaciarse y el p95 llega a unos 60,1 s, un incumplimiento del SLO. Con 7 huecos (unas 9,3 llamadas por segundo) el conector a veces pasa del límite: con "Reintentos máximos" a 0, a 3 de 20 semillas les rechazaron lotes. Seis es lo máximo que se mantiene lejos de él.

Para el reto de coste, un diseño de prueba se queda en el 22 % del coste de la referencia, por debajo del objetivo del 50 %. Mantiene el mismo conector de 6 huecos, la Cola y la Cola de mensajes fallidos, y lee los lotes de un Almacén de datos ClickHouse (unos 250 $ al mes aquí) en vez de Snowflake. El freno no depende del almacén; la factura sí.

La Cola de mensajes fallidos no cuesta nada mientras está vacía. Está para un lote que falla por otra razón (un registro que el CRM rechaza, una caída más larga que los reintentos), de modo que un fallo se guarda para reprocesarlo en vez de perderse. Las pruebas cuentan los lotes en la cola de fallidos como fallos, así que no puede esconder una sincronización que no funciona.

## Por qué falla el primer intento

El primer intento dimensiona el conector para el recálculo: 16 huecos, suficientes para enviar los 16 lotes por segundo según llegan, con los 3 reintentos predeterminados de la Cola y sin Cola de mensajes fallidos. Cuesta los mismos 1.539 $ y supera "Un día normal" (p95 de unos 1,4 s): 4 llamadas por segundo están lejos de cualquier límite.

"Un nuevo modelo de abandono recalcula a todos los clientes: 4 veces los lotes durante 30 s" lo rompe. El conector sigue el ritmo del Planificador, así que el CRM recibe unas 16 llamadas por segundo y rechaza unas 6. Cada lote rechazado vuelve a la Cola, espera 1, 2 y 4 s y se envía otra vez a la misma multitud. Unos 37 lotes (3.700 clientes) agotan sus reintentos y se pierden. La prueba falla por peticiones descartadas en todas las semillas. Con una Cola de mensajes fallidos conectada, los mismos lotes acaban allí, y la prueba sigue fallando.

Subir "Reintentos máximos" a 10 con los mismos 16 huecos también pasa aquí (p95 de unos 24 s): cada lote sigue llamando hasta que una llamada entra. Cuesta más de lo que parece. Cada reintento vuelve a leer el lote del almacén, que va ocupado en torno al 45 % durante el recálculo en vez de un 28 %, y un CRM real cuenta los 429 contra tu cuota diaria o bloquea a un cliente que los ignora una y otra vez. Ajustar el ritmo por debajo del límite hace llegar los mismos lotes sin ninguna llamada rechazada.

## Lo que el simulador deja fuera

Los CRM reales suelen limitar también las llamadas por cada 10 segundos y por día, no solo por segundo, y responden a un 429 con una cabecera Retry-After; aquí el límite es un único cubo de 10 llamadas por segundo. Las herramientas reales de ETL inverso también comparan la tabla del almacén por su cuenta; la consulta que encuentra los clientes cambiados no se simula, y los lotes simplemente aparecen en la Cola. El campo "Límite de la API" del conector no se simula, así que el número de huecos es el freno. No se juzga si el CRM fusiona bien los registros.

## Cosas que probar

- Pon el conector de la referencia con una Concurrencia por instancia de 16 y ejecuta la prueba oculta: la misma Cola, ahora con lotes perdidos.
- Prueba la Concurrencia por instancia predeterminada de 4 y mira cómo el p95 del recálculo llega al límite.
- Conecta el primer intento a una Cola de mensajes fallidos y cuenta lo que cae en ella durante el recálculo.
