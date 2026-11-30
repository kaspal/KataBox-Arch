# ETL inverso hacia un CRM

## El producto

Diriges el equipo de datos de una app de suscripción con 20 millones de clientes. Tus modelos viven en el Almacén de datos (Snowflake): cada cliente tiene un riesgo de abandono, un valor de vida y una recomendación de plan. El equipo de marketing trabaja en un CRM y quiere esas puntuaciones en cada ficha de cliente, para que una campaña pueda apuntar a "riesgo alto, valor alto" sin pedirte un CSV.

Eso es ETL inverso: los datos salen del almacén y vuelven a una herramienta operativa. Un Planificador encuentra los clientes cuyas puntuaciones cambiaron y los pone en una Cola, 100 clientes por lote. Un Conector de datos toma cada lote, lee sus filas del almacén y las inserta o actualiza en el CRM con una llamada a la API.

El CRM no es tuyo. Su API permite a tu cuenta **10 llamadas por segundo**. Una llamada por encima del límite se rechaza con un HTTP 429, y el lote que llevaba no se escribe.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico pico | 4 lotes/s (400 clientes por segundo) |
| Tiempo p95 hasta que un lote llega al CRM | 30 s o menos (60 s durante un recálculo) |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Lotes perdidos | ninguno |
| Lotes que quedan en una Cola de mensajes fallidos | ninguno |
| Presupuesto | 2.200 $ al mes |

## El tráfico

No hay una API de cara al usuario. El Planificador publica los lotes en la Cola a medida que cambian las puntuaciones.

- **Sincronizar un lote de cuentas cambiadas** (100 %). El Conector de datos consume un lote, lo lee del Almacén de datos (unos 300 ms) y llama al CRM (unos 250 ms en la mediana, 1,5 s en el p99). El tiempo se mide desde que se publica el lote hasta que el CRM lo acepta.

Lo rápido que va la sincronización depende del conector. Cada hueco (Instancias × Concurrencia por instancia) trabaja con un lote a la vez y lo retiene durante toda la lectura y la llamada, unos 0,75 s en total. El campo "Límite de la API" del Conector de datos no se simula: los huecos son los que marcan el ritmo.

Un lote cuya llamada falla vuelve a la Cola y se reintenta tras una breve espera ("Reintentos máximos", con la espera doblándose cada vez). Cuando se acaban los reintentos, el lote va a una Cola de mensajes fallidos si hay una conectada, y si no se pierde.

Unas cuantas veces al mes el equipo de ciencia de datos publica un modelo nuevo, y la puntuación de todos los clientes cambia a la vez.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico de arriba.

Hay una prueba más oculta, y solo ves su nombre: **Un nuevo modelo de abandono recalcula a todos los clientes: 4 veces los lotes durante 30 s**. Tu diseño tiene que superar las dos.
