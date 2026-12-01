# Presencia para 10 millones de usuarios

## El producto

Llevas la presencia de una gran aplicación de mensajería: el punto verde que dice que un amigo está conectado. Mientras la aplicación está abierta en un teléfono, mantiene una conexión WebSocket con tu plataforma, y por la tarde la tienen abierta 10 millones de personas. Casi todas esas conexiones están inactivas: un usuario solo se entera de vez en cuando de un cambio de estado de un amigo. Cuando alguien cambia su estado, el cambio se publica y se envía a sus amigos. Un usuario cuya conexión se ha caído ve puntos desactualizados y no recibe mensajes, así que casi todos tienen que seguir conectados, también mientras despliegas.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 5000 peticiones/s y 10 000 000 de conexiones abiertas |
| Latencia p95 | 250 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Usuarios conectados | 95 % o más en cada segundo |
| Presupuesto | 2000 $ al mes |

## El tráfico

Hay tres tipos de petición:

- **Usuarios con la aplicación abierta**. 10 000 000 de usuarios mantienen una conexión WebSocket abierta, a través de un balanceador de carga hasta una pasarela WebSocket. Están todos conectados desde el principio. Cada usuario recibe un cambio de estado más o menos cada 200 segundos, así que la plataforma envía 50 000 mensajes por segundo en total. Cada conexión abierta ocupa unos 20 KB de memoria de la pasarela. Para un usuario, la latencia es el tiempo de entregar un mensaje. Un intento de conexión rechazado cuenta como error, y la aplicación lo vuelve a intentar tras su espera de reconexión (1 s por defecto).
- **Abrir la lista de amigos con sus puntos de conexión** (90 % de las peticiones, 4500 rps). La petición pasa por un borde opcional hasta un App Server, que lee el estado de los amigos de un almacén en memoria como Redis.
- **Cambiar mi estado** (10 %, 500 rps). La petición pasa por un borde opcional hasta un App Server, que escribe el estado nuevo en el almacén en memoria y publica el cambio. Un Worker al otro lado del tema lo toma y lo envía a las pasarelas de los amigos. La latencia se mide hasta que el Worker termina.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Una pasarela se reinicia durante un despliegue**. Tu diseño tiene que superar las dos.
