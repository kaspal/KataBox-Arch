# Construye tu propio log de mensajes

## El producto

Llevas la columna vertebral de eventos de una empresa de pagos: un log de mensajes compartido y particionado. Los servicios de cuentas añaden un evento por cada movimiento de dinero en una cuenta (un pago con tarjeta, una transferencia recibida, una comisión), y un grupo de consumidores del libro mayor lee el log y aplica cada evento a la base de datos del libro mayor. El saldo que el cliente ve en la app sale de ese libro mayor.

Los eventos de una cuenta deben aplicarse en orden, así que el log entrega un evento por partición a la vez, y cada partición la lee un solo consumidor del grupo. Eso convierte el número de particiones en el ancho real del log: es cuántos eventos pueden aplicarse a la vez, por muchos consumidores que arranques. El log también tiene que decidir qué hacer cuando un consumidor se queda callado. Guarda las particiones de ese consumidor, y los eventos que estaba aplicando, hasta que vence su sesión, por si vuelve.

Un evento debe llegar al libro mayor en menos de un segundo. El día de cobro llegan dos veces y media los eventos habituales, y ese es también el día en que es más probable que un despliegue malo tire los consumidores.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 eventos/s (2500/s el día de cobro) |
| Latencia p95 (desde que se añade hasta que se aplica en el libro mayor) | 1000 ms o menos (15 s mientras se recupera de una caída) |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1900 $ al mes |
| Eventos perdidos | Ninguno |

## El tráfico

- **Añadir un evento de cuenta y aplicarlo al libro mayor** (100 %). Un servicio de cuentas llama a tu Producer API, que añade el evento a un Stream. Un consumidor del libro mayor (un Worker en el enlace de consumo del Stream) lo lee, le dedica unos 10 ms y lo escribe en una base de datos SQL del libro mayor. Mantiene su hueco, y el evento mantiene su partición, hasta que termina la escritura. Hay alrededor de un millón de cuentas activas.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Una hora normal**: el tráfico de arriba, en el pico.
- **Día de cobro: dos veces y media los eventos**: 2,5 veces el tráfico durante 40 segundos.

Hay una prueba más oculta, de la que solo ves el nombre: **Los consumidores se caen y reinician en el pico del día de cobro**. Admite un p95 de hasta 15 s. Tu diseño tiene que superar las tres.
