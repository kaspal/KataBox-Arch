# Grafo social (seguidores)

## El producto
Llevas el grafo de seguimientos de una app social con 50 millones de miembros. Los miembros se siguen entre sí, y cada perfil muestra cuántos seguidores tiene esa persona. Unos pocos miembros son famosos y los siguen millones; la mayoría tiene unos cientos de seguidores.

La app también sugiere «personas que quizá conozcas»: cuentas que siguen las personas a las que sigues y a las que tú todavía no sigues. Es una pregunta de amigos de amigos. Un miembro sigue a unas 60 cuentas, así que responderla supone mirar unas 60 + 60 × 60 = 3660 relaciones de seguimiento. Las sugerencias tienen que incluir los seguimientos de hace un momento, así que se calculan cuando el miembro las pide, no se guardan de antemano.

El equipo midió esa pregunta en los dos tipos de almacén:
- En una base de datos SQL, es un self-join sobre la tabla de seguimientos. Lee las filas y las entradas de índice de los 3660 seguimientos, unos 384 KB, así que la base de datos tarda unas 7 veces lo que tarda en una lectura de una fila.
- Una base de datos de grafos guarda los seguimientos de cada miembro junto al miembro y los recorre directamente. Visita las mismas 3660 relaciones, al ritmo que marcan las relaciones por milisegundo de la tarjeta.

## Lo que debes cumplir
| Objetivo | Valor |
| --- | --- |
| Tráfico pico | 12 000 peticiones/s |
| Lecturas | 93 % de las peticiones |
| Latencia p95 | 150 ms o menos |
| Disponibilidad | 99,9 % o más |
| Errores | 0,5 % o menos |
| Presupuesto | 1400 $ al mes |

## El tráfico
Las peticiones de los miembros llegan a tus App Servers, a través de un edge si quieres uno. Los miembros, sus perfiles y sus seguimientos viven en un único almacén de datos que eliges tú: una base de datos SQL o una base de datos de grafos.
- **Ver un perfil** (85 %). Un App Server puede mirar en una caché y luego lee el perfil y su número de seguidores del almacén. Los perfiles son pequeños, unos 2 KB, y los miembros famosos se llevan la mayoría de las visitas (una popularidad Zipf de 1,1).
- **Personas que quizá conozcas** (8 %). Un App Server pregunta al almacén por los amigos de amigos, como se describe arriba. Cada miembro pide sus propias sugerencias, así que estas peticiones se reparten entre muchos más miembros que las visitas a perfiles (una popularidad Zipf de 0,8).
- **Seguir a alguien** (7 %). Un App Server escribe el seguimiento en el almacén, y luego puede escribir en una caché el perfil nuevo del miembro seguido con su número de seguidores.

## Las pruebas
Hay una prueba visible. Puedes ejecutarla tantas veces como quieras:
- **Una tarde normal**: el tráfico descrito arriba, en su pico.

Hay dos pruebas ocultas más, de las que solo ves el nombre: **Las sugerencias pasan a la pantalla de inicio** y **Llega una celebridad**. Tu diseño tiene que superar las tres.
