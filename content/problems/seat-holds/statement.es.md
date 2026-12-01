# Reservas temporales de asientos

## El producto

Llevas el backend de venta de entradas para conciertos. Un fan abre un evento, mira el plano de asientos y pulsa un asiento. El asiento queda entonces retenido para ese fan durante 10 minutos mientras paga. Si paga a tiempo, el asiento es suyo; si no, la retención caduca y el asiento vuelve a la venta. Una retención es temporal por naturaleza, así que vive solo en un almacén en memoria con caducidad, nunca en la base de datos. Dos fans no pueden retener el mismo asiento a la vez: al que pague segundo se le cobraría un asiento ya vendido. El plano de asientos puede ir un segundo o dos por detrás; lo que decide es la retención.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 4000 peticiones/s |
| Latencia p95 | 150 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 1 % o menos |
| Presupuesto | 1500 $ al mes |

## El tráfico

Las peticiones de los fans llegan a tus App Servers, a través de un edge si quieres uno.

- **Mostrar el plano de asientos** (70 %). Un App Server lee el plano de asientos de una sección de la base de datos SQL. Las lecturas pueden ir a cualquier miembro del clúster de la base de datos. Un plano de asientos ocupa unos 64 KB, y hay 2000 secciones entre todos los eventos a la venta; los eventos grandes se llevan la mayoría de las visitas.
- **Retener un asiento** (25 %). Un App Server lee la retención del asiento de la caché en memoria y luego escribe ahí la retención. Hay 50 000 asientos a la venta. El 30 % de las retenciones son de uno de 20 asientos de primera fila que todo el mundo quiere. Si dos retenciones leen "libre" antes de que ninguna escriba, a los dos fans se les dice que el asiento es suyo. El simulador lo cuenta como un conflicto.
- **Comprar un asiento retenido** (5 %). Un App Server comprueba la retención en la caché y luego escribe el pedido en la primaria de la base de datos SQL.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Una hora normal de venta**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Sale a la venta una gira de estadios** y **Todos pulsan la primera fila**. Tu diseño tiene que superar las tres.
