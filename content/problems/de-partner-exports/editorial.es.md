# Editorial

## A dónde va el tiempo

La exportación son 600 ficheros independientes. Cada uno cuesta su trabajo (unos 2 segundos-ejecutor de media, 1200 en total), la sobrecarga por tarea de la tarjeta de lotes (0,2 s, así que 120 s en toda la noche), un poco de ruido y su subida al Almacenamiento de objetos (unos 50 ms). Hecho uno detrás de otro, suma unos 1370 s: 23 minutos de una ventana de 30. Cabe, con unos 7 minutos de sobra.

Esos 7 minutos son el problema. Todo lo que cueste un poco por fichero se paga 600 veces seguidas. Una noche en la que cada subida tarda 2 s más, la exportación en serie necesita 600 × 2 s = 1200 s más, y los socios recogen carpetas a medio llenar a las 06:00.

Los ficheros no dependen unos de otros, así que el trabajo puede generar varios a la vez. Con el trabajo repartido entre tareas en paralelo, la duración del trabajo es más o menos el trabajo total dividido entre los ejecutores, y un retraso por fichero se divide igual.

## El diseño de referencia

Un Planificador Airflow conectado con HTTP a una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con 1 instancia y 4 ejecutores por nodo (los ejecutores por defecto; el número de instancias pasa de su valor por defecto, 4, a 1), conectada con Query a una tarjeta de Almacenamiento de objetos Amazon S3. Cuesta unos 199 $ al mes: 175 $ del nodo de lotes, 20 $ del planificador y 4 $ de las subidas.

"Una noche normal" termina en unos 348 s, menos de 6 minutos de los 30. "El almacenamiento de los socios va lento esta noche: cada subida tarda 2 s más" añade 1200 s de espera, pero cuatro tareas esperan a la vez, así que el trabajo termina en unos 652 s, todavía menos de 11 minutos. El fichero del socio más grande, unos 25 s de trabajo, nunca marca el ritmo: los otros tres ejecutores siguen mientras corre.

¿Por qué 1 nodo y no los 4 por defecto? Un nodo ya tiene 4 vCPU, y 4 tareas en paralelo dan a la noche lenta un margen de casi 20 minutos. Los 4 nodos por defecto (16 ejecutores) costarían 700 $ al mes solo la tarjeta de lotes, por encima del presupuesto, para ahorrar minutos que nadie necesita.

No hay reto de coste para este problema: el diseño más barato que encontró la búsqueda y que pasa todas las pruebas cuesta el 90 % de la referencia, no menos del 80 % que necesita un reto.

## Por qué falla el primer intento

El primer intento mantiene el script de hoy: una tarjeta de lotes con 1 nodo y 1 ejecutor por nodo. Cuesta los mismos 199 $ al mes, porque la máquina es la misma; solo usa una de sus cuatro vCPU. Pasa "Una noche normal" en unos 1370 s, con la tarjeta de lotes ocupada el 72 % de la prueba.

"El almacenamiento de los socios va lento esta noche: cada subida tarda 2 s más" lo rompe. Cada una de las 600 subidas espera 2 s más, una detrás de otra, 1200 s más en total. A los 1800 s todavía está escribiendo ficheros, y el trabajo no cumple su plazo (un SLO Breach). La máquina no es el problema: tres de sus cuatro vCPU están paradas toda la noche.

Otros primeros intentos:

- **Dos ejecutores.** 1 nodo con 2 ejecutores termina una noche normal en unos 687 s y la noche lenta en unos 1300 s: pasa, con 8 minutos de sobra. Con tres ejecutores, la noche lenta termina en unos 868 s.
- **Más máquinas, un fichero cada una.** 4 nodos con 1 ejecutor cada uno cuestan unos 724 $ al mes, por encima del presupuesto: cuatro máquinas haciendo lo que puede hacer una.

## Lo que el simulador deja fuera

Leer las ventas de cada socio forma parte del trabajo de la tarea, no es una llamada aparte a una base de datos o a un almacén de datos. Una exportación real también tiene que gestionar el fichero de un socio que falla: el simulador reintenta una tarea cuya subida falla, mientras que un trabajo real puede tener que mandar a un socio un fichero tarde, o marcarlo como incompleto. La lentitud de las subidas son 2 s fijos sumados a cada escritura; la limitación real de un almacenamiento va y viene, y a menudo afecta más a unos prefijos que a otros. Las exportaciones reales también suelen escribir un fichero marcador (un objeto `_SUCCESS`) cuando la carpeta de un socio está completa, para que el socio nunca lea un fichero a medio escribir. El coste mensual supone que el nodo de lotes funciona todo el mes; un trabajo nocturno real puede correr en un clúster que arranca a las 05:30 y se para cuando termina.

## Cosas que probar

- Pon "Ejecutores por nodo" a 1 en la referencia y ejecuta la prueba oculta: la misma máquina, ahora un fichero cada vez.
- Prueba con 2 ejecutores: pasa, pero compara su noche lenta (unos 1300 s) con la de la referencia (unos 652 s).
- Calcúlalo antes de ejecutarlo: con 4 ejecutores, ¿cuánto más podría tardar cada subida antes de que la referencia pase de 1800 s?
