# Eventos tardíos en la facturación por horas

## El producto

Llevas la facturación de una plataforma de APIs que cobra a sus clientes por llamada. Cada llamada a la API que sirven tus pasarelas se mide: el servicio de medición publica un evento de uso en un Stream (Kafka), y un Procesador de streams (Apache Flink) suma los eventos por cliente en ventanas de una hora, según el momento en que ocurrió cada llamada. Cada hora cerrada se convierte en una línea de factura en una Base de datos SQL, y la página de uso del cliente y sus alertas de gasto leen de ahí.

La facturación tiene dos reglas. El uso de una hora debe estar en la factura poco después de que termine la hora, para que los clientes vean su gasto y salten sus alertas. Y toda llamada debe facturarse: una llamada que se queda fuera de su hora es dinero que la empresa nunca cobra, y un cliente que encuentra un hueco deja de fiarse de la factura.

Los eventos de uso en sí llegan casi al momento. Tu propia tubería es otra cosa. Cuando falla un nodo de Flink, el trabajo se detiene hasta que se reinicia en un nodo nuevo, y eso puede tardar una hora. Mientras tanto los eventos esperan en el Stream, y cuando el trabajo vuelve, se procesan mucho después de que haya terminado su hora.

**Tiempo escalado.** El simulador ejecuta minutos, no horas, así que el tiempo se reduce 120 veces: 1 segundo simulado equivale a 2 minutos reales. Una ventana de una hora son 30 segundos simulados, y una caída de una hora son 30 segundos. El ritmo de eventos es por segundo simulado. Todos los números de abajo son en tiempo simulado salvo que se diga otra cosa.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 2.000 eventos de uso/s |
| Tiempo p95 desde una llamada hasta su línea de factura | 50 s o menos (100 minutos reales) |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Eventos tardíos (fuera de su hora) | 0,1 % o menos de los eventos en ventanas |
| Eventos perdidos | ninguno |
| Presupuesto | 1.100 $ al mes |

## El tráfico

- **Medir una llamada a la API** (100 %). La petición puede pasar por un balanceador de carga y llega al servicio de medición (tus Servidores de aplicaciones), que publica el evento de uso en el Stream. El Procesador de streams lo consume y lo suma a su ventana horaria. Los eventos llegan al Stream unos 0,1 s después de la llamada (1 s en el p99).

Hay unos 200.000 medidores de clientes.

## Cómo funcionan las ventanas

- **Ventana.** Pon la Ventana del Procesador de streams en Tumbling con una Duración de la ventana de 30 s (una hora real): cada evento cuenta en la hora en que ocurrió su llamada.
- **Cuándo sale una línea de factura.** Una ventana se cierra en su final más el Retraso de la marca de agua, y entonces salen sus totales. El tiempo hasta una línea de factura se mide para cada evento desde la llamada hasta que el resultado de su ventana sale del procesador, así que incluso un evento que llega al momento espera al resto de su hora.
- **Eventos tardíos.** Un evento que llega al procesador después de que su ventana se haya cerrado actualiza esa ventana si está dentro del Retraso permitido (la actualización sale en el acto). Pasado el Retraso permitido, es un evento tardío: se cuenta como tardío y se queda fuera de la factura.
- **Huecos.** Un Stream entrega cada partición a un solo hueco del procesador (Instancias × Concurrencia por instancia) a la vez, así que las Particiones del Stream limitan cuántos huecos pueden trabajar.

El simulador no envía las escrituras del procesador a la Base de datos SQL (una fila por cliente y hora); conecta igualmente el Procesador de streams a ella, como lo haría tu tubería real.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba, en el pico.

Hay una prueba más oculta, y solo ves su nombre: **Falla un nodo del procesador y el trabajo de facturación vuelve una hora después**. Tu diseño tiene que superar las dos.
