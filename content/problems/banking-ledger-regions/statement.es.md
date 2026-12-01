# Libro mayor bancario en varias regiones

## El producto

Tienes el libro mayor central de un banco minorista. Cada pago con tarjeta, transferencia y nómina se registra en él, y las apps, las sucursales y los socios del banco leen saldos de él todo el día. El banco funciona en más de una región de la nube para que perder una no lo detenga. La regla del regulador es sencilla: una vez que el libro mayor ha confirmado un apunte, nunca debe desaparecer, falle lo que falle. Un apunte que falla se puede reintentar; un apunte confirmado que desaparece es dinero del que el banco no puede dar cuenta. Y nunca debe haber dos libros mayores que crean ser cada uno el auténtico.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 2000 peticiones/s |
| Latencia p95 | 800 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Apuntes perdidos | Ninguno |
| Presupuesto | 2600 $ al mes |

## El tráfico

Las apps y las sucursales del banco llegan a tu Ledger API, un App Server, a través de un edge si quieres uno. Hay 10 millones de cuentas.

- **Leer el saldo de una cuenta** (70 %). Un App Server lee el saldo del libro mayor en SQL. Una lectura va a un miembro del clúster de la base de datos en la propia región del App Server cuando lo hay.
- **Registrar una transferencia** (30 %). Un App Server escribe el apunte en el primario del libro mayor, esté donde esté. Si tu diseño conecta el App Server a un servicio de coordinación, primero toma un bloqueo de él, y el bloqueo solo se concede al lado que llega a una mayoría de sus miembros.

Las réplicas del libro mayor copian el primario de forma asíncrona por defecto, unos 50 ms por detrás. En este problema, cuando muere un primario asíncrono, los apuntes que confirmó en ese último tramo aún no habían llegado a ninguna réplica: cuentan como perdidos. Un apunte que aceptan dos primarios, uno a cada lado de una partición de red, cuenta como un conflicto.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día laborable normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Se apaga la región del primario** y **La región del primario queda aislada 30 s**. Las dos encuentran por sí mismas la región que tiene el primario del libro mayor. Tu diseño tiene que superar las tres.
