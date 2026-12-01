## 1

¿Cuántos eventos se están aplicando en el mismo instante el día de cobro? Cada uno ocupa una partición hasta que termina su escritura en el libro mayor. Compara ese número con el número de particiones del Stream, y luego con el número de huecos de consumidor que dibujaste. ¿Cuál de los dos te limita?

## 2

Los consumidores que pasan del número de particiones se quedan parados, así que sube primero las particiones y luego da a los consumidores huecos suficientes para llenarlas. Después piensa en la caída: cuando los consumidores vuelven, los eventos que tenían siguen ocupando sus particiones hasta que vence el session timeout. En el pico del día de cobro eso es una buena parte del ancho del log, perdida durante 45 segundos por defecto.

## 3

Un Stream Kafka con 96 particiones y un session timeout de 10 s. Cuatro tarjetas Worker Celery como consumidores del libro mayor, cada una con 3 instancias (8 huecos cada una) y un tiempo de servicio de 10 ms, todas escribiendo en un único libro mayor PostgreSQL. Una Producer API en Go delante del Stream.
