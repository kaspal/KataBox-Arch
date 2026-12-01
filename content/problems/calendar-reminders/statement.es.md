# Recordatorios de calendario

## El producto

Llevas los recordatorios de una app de calendario. La gente añade reuniones, clases y llamadas, y pide que se las recuerden: al empezar, o 5, 10 o 15 minutos antes. Un recordatorio es una notificación push en el móvil. Solo sirve si llega a tiempo: un «tu reunión empieza ahora» que aparece un minuto tarde es peor que nada.

La mayoría de las reuniones empiezan en punto. Así que la mayoría de los recordatorios vencen en los mismos pocos minutos y, dentro de esos minutos, en el mismo segundo. A tu reloj le da igual: lanza cada recordatorio a su hora, todos a la vez.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 recordatorios/s |
| Tiempo de entrega p95 | 30 s o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1100 $ al mes |
| Recordatorios perdidos | Ninguno |

El tiempo de entrega se mide desde la hora del recordatorio hasta que el proveedor de push lo ha aceptado.

## El tráfico

- **Enviar un recordatorio** (100 %). Un Scheduler (el reloj de recordatorios) publica cada recordatorio que vence en un broker. Un Worker lo toma, dedica unos 5 ms a preparar el mensaje y llama al proveedor de push. El Worker conserva su hueco durante toda la llamada.

El proveedor de push responde en unos 40 ms de mediana, con una cola lenta que llega a 300 ms en el p99. Acepta como mucho 6000 llamadas por segundo de tu cuenta. Una llamada por encima del límite se rechaza (un HTTP 429): el Worker falla ese mensaje, y el broker lo vuelve a intentar más tarde, hasta su límite de reintentos.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un minuto tranquilo**: el tráfico descrito arriba, en su pico, sin nada que venza en punto.

Hay una prueba oculta más, de la que solo ves el nombre: **La hora en punto**. Tu diseño tiene que superar las dos.
