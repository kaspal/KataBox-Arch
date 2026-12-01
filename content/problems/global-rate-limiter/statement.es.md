# Limitador de tasa global

## El producto

Vendes a empresas una API de búsqueda de direcciones: envías una dirección postal y recibes sus coordenadas. Funciona en dos regiones, us-east y eu-west, y las llamadas de cada cliente van a la más cercana. Cada búsqueda llama a un proveedor de datos de mapas, y tu contrato con él permite 1700 llamadas por segundo para toda tu cuenta. Por encima de eso, responde «429 Too Many Requests» a todo el mundo, incluidos tus mejores clientes.

Así que la clave de API de cada cliente tiene un límite de plan: **500 búsquedas por segundo, en todo el mundo**. Es un único número para las dos regiones juntas, no 500 en cada una. Existe para que ningún cliente, por mal que se porte su código, pueda gastarse la capacidad del proveedor que todos comparten.

Hay dos reglas más que vienen de la experiencia. Una búsqueda no debe esperar a una llamada a la otra región solo para consultar un contador: los clientes de Europa pagarían el océano en cada petición. Y el limitador es una red de seguridad, no parte del producto: si falla su almacén de contadores, las búsquedas tienen que seguir funcionando.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 1000 peticiones/s |
| Latencia p95 | 150 ms o menos |
| Errores | 0,1 % o menos |
| Disponibilidad | 99,9 % o más |
| Presupuesto | 450 $ al mes |

## El tráfico

La mitad de las llamadas de cada cliente llegan desde América y la otra mitad desde Europa. Una llamada pasa por al menos un componente de borde y después por un App Server de la Lookup API, que llama al proveedor de datos de mapas (unos 30 ms de mediana, y como mucho 1700 llamadas por segundo para la cuenta).

- **Buscar una dirección** (60 %). Llamadas de las claves de 20 clientes normales, unas 30 por segundo por clave.
- **El cliente más grande geocodifica sus entregas** (39 %). Una clave, unas 390 llamadas por segundo: cerca de su plan, y todas legítimas.
- **Llamadas del trabajo desbocado de un cliente** (1 %). Una clave más, marcada como abusiva. Rechazar sus llamadas de más cuenta como un éxito; rechazar las llamadas de cualquier otro cuenta como un error.

Puedes colocar tarjetas en regiones. Una llamada entre dos regiones tarda 70 ms en cada sentido. Un Rate Limiter guarda una cubeta de tokens por clave de API, en su propio almacén de contadores: dos tarjetas de limitador nunca comparten sus cuentas. Su propiedad On failure decide qué pasa cuando se pierde ese almacén: Closed rechaza todas las peticiones, Open deja pasar todas las peticiones, sin límite.

## Las pruebas

Hay dos pruebas visibles. Puedes ejecutarlas tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.
- **Un limitador pierde su almacén de contadores**: en el segundo 20, la primera tarjeta Rate Limiter de tu diseño pierde su almacén durante 30 s.

Hay una prueba oculta más, de la que solo ves el nombre: **El trabajo de un cliente se desboca en todo el mundo**. Tu diseño tiene que superar las tres.
