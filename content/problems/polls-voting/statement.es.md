# Encuestas y votaciones

## El producto

Tienes el servicio de votaciones de un concurso de talentos que se emite en directo por televisión. Durante la emisión, los espectadores votan en la app del programa por la actuación que más les gustó, y pueden abrir cualquier encuesta para ver sus totales del momento. La regla es sencilla: un voto por espectador y encuesta. A algunos clubes de fans no les gusta esa regla. Usan scripts que envían una y otra vez los votos de las mismas cuentas, con la esperanza de que alguno cuente dos veces. Un voto contado dos veces cambia quién se va a casa, así que no puede pasar nunca. Y cuando el presentador dice «vota ahora», todo el público vota en los mismos pocos segundos.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 500 rps |
| Latencia p95 (un voto: hasta que queda registrado) | 3 s o menos |
| Disponibilidad | 99,9 % o más |
| Tasa de errores | 0,5 % o menos |
| Votos perdidos | Ninguno |
| Presupuesto | 2400 $ al mes |

## El tráfico

Las peticiones de los espectadores llegan a tu Voting API, un App Server, a través de un edge si quieres uno.

- **Emitir un voto** (80 %). Registrar un voto son dos llamadas al almacén de datos: primero una lectura, «¿ha votado ya este espectador en esta encuesta?», y después una escritura que registra el voto. La Voting API puede hacer las llamadas ella misma, o publicar el voto en una cola y dejar que un Worker las haga. La latencia se mide hasta que el voto queda registrado, no hasta que la app responde. Hay 5 000 000 de espectadores. El 10 % de los votos viene de 300 cuentas de clubes de fans cuyos scripts envían el mismo voto una y otra vez. Si dos copias del voto de una cuenta leen «todavía no ha votado» antes de que ninguna escriba, se registran las dos. El simulador lo cuenta como un conflicto: un voto doble.
- **Ver los totales de una encuesta** (20 %). La Voting API lee los totales de la encuesta en el almacén de datos, a través de una caché si añades una. Hay 2000 encuestas, y la que está en antena se lleva la mayoría de las lecturas.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche con el programa en directo**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **El presentador dice «vota ahora»**. Tu diseño tiene que superar las dos.
