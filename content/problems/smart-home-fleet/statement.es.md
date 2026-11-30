# Flota de hogar inteligente

## El producto

Llevas la nube detrás de una marca de dispositivos para el hogar: enchufes, termostatos, luces y sensores de puerta. Por la tarde hay 3 000 000 conectados. Cada uno mantiene una conexión MQTT con tus brokers, que es como tu plataforma llega a él, y envía sus lecturas (consumo, temperatura, puerta abierta o cerrada) a tu plataforma cada pocos minutos. Las lecturas van a una base de datos de series temporales, de donde la app saca sus gráficas.

La gente también controla sus dispositivos desde una app del móvil: encender las luces, ajustar la calefacción. Una orden se registra en una base de datos y se envía al dispositivo, que acusa recibo (MQTT QoS 1); luego la orden se marca como entregada. Una orden que nunca llega, o un móvil que espera segundos una respuesta, es de lo que se quejan los usuarios. Y cuando un nodo del broker se reinicia para una actualización, los dispositivos que tenía deben volver sin tumbar a los demás.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 6000 peticiones/s y 3 000 000 de dispositivos conectados |
| Latencia p95 | 500 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Dispositivos conectados | 95 % o más en cada segundo |
| Órdenes perdidas o en la cola de mensajes fallidos | Ninguna |
| Presupuesto | 1900 $ al mes |

## El tráfico

Hay tres tipos de petición:

- **Dispositivos conectados**. 3 000 000 de dispositivos mantienen una conexión MQTT con un IoT broker. Todos están conectados desde el principio. Una instancia de EMQX mantiene hasta 1 000 000 de conexiones y acepta hasta 10 000 nuevas por segundo. Una conexión rechazada cuenta como error, y el dispositivo vuelve a intentarlo tras su espera de reconexión (1 s por defecto). Los brokers también llevan unos 600 mensajes por segundo hacia los dispositivos.
- **Enviar una lectura** (90 % de las peticiones, 5400 por segundo). Pasa por tarjetas de borde opcionales hasta un servicio de ingesta de telemetría, un App Server, que la escribe en una base de datos de series temporales.
- **Enviar una orden a un dispositivo** (10 %, 600 por segundo). Desde la app del móvil, pasa por tarjetas de borde opcionales hasta la Command API, un App Server, que registra la orden en una base de datos SQL. Luego la orden se envía al dispositivo, se espera su acuse de recibo y la orden se marca como entregada en la base de datos. La API puede pasar la entrega a un broker y a un worker después de registrar la orden, o hacerla ella misma. La latencia se mide hasta que la orden queda marcada como entregada.

El viaje de ida y vuelta a un dispositivo, con su acuse de recibo, tarda unos 120 ms de mediana y hasta unos 800 ms (una red doméstica es lenta y variada). Es la llamada externa `devices` de las rutas.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una tarde normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Un nodo del broker se reinicia para una actualización** y **Las redes domésticas se vuelven lentas**. Tu diseño tiene que superar las tres.
