# Resúmenes de notificaciones

## El producto

Tienes el resumen de la mañana de una app de chat para equipos. En vez de un aviso por cada mención, la gente puede pedir un correo al día: todo lo que pasó mientras no estaba, agrupado por canal. Lo leen con el primer café, así que tiene que estar en su bandeja de entrada a las 7:00. Un resumen solo se puede construir cuando ya ha entrado la actividad de la noche, así que el trabajo empieza a las 6:50. Eso deja diez minutos para construir y enviar todos los resúmenes. Un resumen que llega a las 7:20 es uno que nadie lee.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Resúmenes | 30 000 cada mañana |
| Todos los resúmenes enviados | En 600 s desde el inicio del trabajo |
| Tasa de errores | 0,1 % o menos |
| Resúmenes perdidos | Ninguno |
| Presupuesto | 3600 $ al mes |

## El tráfico

No hay tráfico de usuarios que atender: el trabajo de la mañana es toda la carga.

- **Construir y enviar los resúmenes de esta mañana**. A las 6:50 un Scheduler lanza un trabajo Batch de 30 000 tareas, una por resumen. Cada tarea tarda unos 0,3 segundos de ejecutor en reunir las notificaciones de un usuario y maquetarlas, más la sobrecarga de la tarjeta Batch al arrancar la tarea (200 ms por defecto), y lee las notificaciones del usuario de una base de datos. Después el resumen se envía a través del proveedor de correo. La tarea puede llamar al proveedor ella misma, ocupando su ejecutor hasta que el proveedor responde, o publicar el resumen en una cola y dejar que un Worker lo envíe.

El proveedor de correo responde en unos 150 ms de mediana, con una cola lenta que llega a 1 s en el p99. Acepta como mucho 200 llamadas por segundo de tu cuenta; una llamada por encima del límite se rechaza.

El trabajo se juzga por el momento en que se envía su último resumen. La prueba dura 700 s, así que un trabajo que sigue en marcha al final ha incumplido el plazo.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una mañana normal**: el trabajo descrito arriba, con el proveedor a su velocidad habitual.

Hay una prueba oculta más, de la que solo ves el nombre: **El proveedor de correo va lento esta mañana**. Tu diseño tiene que superar las dos.
