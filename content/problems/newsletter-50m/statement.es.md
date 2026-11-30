# Newsletter para 50 millones de lectores

## El producto

Llevas la plataforma de correo de un gran sitio de noticias. Envía dos tipos de correo a través del mismo proveedor de correo externo. El correo transaccional es lo que una persona está esperando ahora mismo: un restablecimiento de contraseña, un código de acceso, un recibo. La newsletter es lo que reciben 50 millones de lectores una vez a la semana, y unas cuantas ediciones más pequeñas salen poco a poco cada día.

A nadie le importa que su newsletter llegue una hora después de que saliera la primera. A todo el mundo le importa que el restablecimiento de contraseña que acaba de pedir tarde un minuto. Y no se puede perder ningún correo, de ninguno de los dos tipos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 700 correos/s en un día normal |
| Latencia p95 | 5 s o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 1000 $ al mes |
| Correos perdidos | Ninguno |

## El tráfico

- **Enviar un correo transaccional** (30 %). Una app del producto llama a la Mail API, un App Server, quizá a través de un componente de borde como un Load Balancer. La API publica el correo en un broker, y un Worker lo toma y llama al proveedor de correo. Se mide hasta completar: desde la petición hasta que el proveedor acepta el correo.
- **Enviar un correo de la newsletter** (70 %). Un Scheduler, el trabajo de la newsletter, publica correos de la newsletter en un broker, y un Worker toma cada uno y llama al proveedor. Los mensajes de la newsletter están marcados como trabajo masivo. Se miden solo hasta que el broker los acepta: la newsletter puede tardar horas en salir.

En el envío semanal, el trabajo publica el número mucho más rápido de lo que ningún proveedor podría entregarlo, y el resto espera en la cola.

El proveedor responde en unos 150 ms de mediana, con una cola lenta que llega a 1,2 s. Acepta como mucho 1500 llamadas por segundo tuyas. Una llamada por encima de ese límite se rechaza (un HTTP 429) y falla, y el correo hay que intentarlo de nuevo. Un Worker conserva su hueco durante toda la llamada.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal, con la newsletter saliendo poco a poco**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **La newsletter semanal sale para 50 millones de lectores** y **Una ola de restablecimientos de contraseña durante el gran envío**. Tu diseño tiene que superar las tres, con menos del 0,1 % de errores y sin perder ningún correo.
