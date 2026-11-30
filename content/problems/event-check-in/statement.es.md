# Control de acceso a eventos

## El producto

Tienes el servicio de control de acceso de una empresa de venta de entradas. Esta noche, conciertos, partidos y espectáculos de todo el país dejan entrar a su público, y cada puerta tiene escáneres que hablan con tu servicio. Cuando un asistente enseña su entrada, el escáner comprueba el código de barras, muestra una luz verde y el sector del asistente, y después el torniquete le da acceso y marca la entrada como usada. Algunos códigos son copias: una captura compartida en un chat de grupo, o una entrada revendida dos veces. Una entrada copiada puede dejar entrar a una persona, nunca a dos. Y cuando un estadio abre sus puertas, los escaneos llegan todos a la vez.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 4000 peticiones/s |
| Latencia p95 | 100 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 850 $ al mes |

## El tráfico

Los escáneres de las puertas llegan a tus App Servers, a través de un edge si quieres uno. Cada asistente hace dos peticiones, una de cada tipo.

- **Comprobar una entrada escaneada** (50 %). Un App Server busca el código de barras en el almacén de datos, a través de una caché si añades una. Esta noche son válidas 3 millones de entradas, y el registro de una entrada ocupa alrededor de 1 KB. Las entradas se vendieron hace días y cada una se escanea más o menos una vez, así que ninguna entrada es mucho más popular que otra.
- **Dar acceso en el torniquete** (50 %). Un App Server lee la entrada del almacén de datos y después la escribe como usada. El 5 % de los accesos son de uno de 200 códigos copiados, con varias copias de cada uno en las puertas. Si dos copias leen «sin usar» antes de que ninguna escriba, entran los dos asistentes. El simulador lo cuenta como un conflicto.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un sábado por la noche con mucho movimiento**: el tráfico descrito arriba, en su pico.

Hay una prueba oculta más, de la que solo ves el nombre: **El estadio abre sus puertas**. Tu diseño tiene que superar las dos.
