# Asignación de pruebas A/B

## El producto

Llevas la plataforma de experimentos de una gran tienda online. Los equipos de producto prueban cambios con usuarios reales: la mitad ve el botón de pago nuevo y la otra mitad el antiguo. Cada página que sirve la web pregunta primero a tu servicio en qué variante de cada experimento en marcha está este usuario, y la página espera la respuesta. Un usuario tiene que recibir la misma variante en cada página que ve, o los números del experimento no significan nada. Cada página registra además lo que vio el usuario: una exposición. El navegador junta las exposiciones y las envía en lotes, y el equipo de datos las analiza después en el lago de datos. Una exposición perdida falsea los resultados, pero nadie la necesita en el mismo segundo.

## Lo que debes cumplir

| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 10 000 peticiones/s |
| Latencia p95 | 100 ms o menos |
| Latencia p99 | 1000 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 1200 $ al mes |
| Mensajes perdidos | Ninguno |

## El tráfico

- **Elegir las variantes de una página vista** (98 %). La petición puede pasar por un balanceador de carga y llega a tus App Servers. Estos pueden leer la asignación guardada del usuario en una base de datos SQL o NoSQL. No están obligados: un App Server también puede calcular él mismo la variante, con un hash del id del usuario y el id del experimento que lo lleva a un grupo, usando reglas de experimento que guarda en memoria. Las reglas cambian unas pocas veces al día; una tarjeta Config (LaunchDarkly, AWS AppConfig o Unleash) puede entregarlas a los App Servers, junto al camino de las peticiones, no en él. Hay 5 millones de usuarios activos.
- **Registrar un lote de exposiciones** (2 %). Un lote de unos 16 KB llega a tus App Servers. Si un App Server lo entrega a un stream o a una cola, un Worker lo toma y lo escribe en su almacén. Sin stream ni cola, el App Server lo escribe él mismo, y la respuesta lo espera. El almacén puede ser una Lakehouse Table (donde trabaja el equipo de datos), o una base de datos SQL o NoSQL. La latencia se mide hasta que el lote queda guardado.

## Las pruebas

Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:

- **Un día normal**: el tráfico descrito arriba, en su pico.

Hay tres pruebas ocultas más, de las que solo ves el nombre: **Un gran lanzamiento: 2,5 veces el tráfico durante 30 s**, **La base de datos cae durante 20 s** y **La tabla del lago va lenta durante 20 s**. Tu diseño tiene que superar las cuatro.
