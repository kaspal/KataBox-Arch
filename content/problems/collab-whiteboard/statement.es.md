# Pizarra colaborativa

## El producto

Llevas una pizarra en línea para equipos. La gente abre una pizarra en el navegador y dibuja en ella a la vez: notas adhesivas, flechas, trazos a mano alzada. Todos los de una pizarra ven moverse el cursor de los demás y aparecer cada trazo mientras se dibuja. El navegador agrupa sus propios movimientos del cursor y sus trazos y envía más o menos una actualización por segundo, y la plataforma pasa cada actualización a todas las demás personas de la misma pizarra.

En el pico, 60 000 personas tienen una pizarra abierta. En un día típico, una pizarra tiene 4 personas. Cuando una actualización llega tarde, los cursores saltan y los trazos aparecen a golpes, y dibujar juntos deja de funcionar.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 3000 peticiones/s y 60 000 conexiones abiertas |
| Latencia p95 | 150 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 2800 $ al mes |

## El tráfico

Hay tres tipos de petición:

- **Personas con una pizarra abierta**. 60 000 navegadores mantienen una conexión WebSocket, a través de un balanceador de carga, con una WebSocket Gateway. Cada uno recibe las actualizaciones de las demás personas de su pizarra: con 4 personas por pizarra, 3 actualizaciones por segundo, así que las pasarelas envían 180 000 mensajes por segundo en total. Para una persona, la latencia es el tiempo que tarda en llegarle una actualización.
- **Dibujar un trazo** (80 % de las peticiones, 2400 por segundo). Por el WebSocket, a través del balanceador de carga, hasta el Board service, un App Server. Este guarda el trazo en una base de datos y lo publica en un broker; un servicio de reenvío al otro lado lo pasa hacia las pasarelas de la pizarra. Su latencia se mide hasta que lo tiene el servicio de reenvío. Hay 200 000 pizarras.
- **Abrir una pizarra** (20 %, 600 por segundo). Por el WebSocket hasta el Board service, que lee la pizarra de la base de datos. Algunas pizarras se abren mucho más que otras (Zipf 0,8).

Una instancia de pasarela Socket.IO mantiene hasta 100 000 conexiones y envía hasta 50 000 mensajes por segundo.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una jornada normal**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **Día de talleres: las pizarras se llenan**. Tu diseño tiene que superar las dos.
