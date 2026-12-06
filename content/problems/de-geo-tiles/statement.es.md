# Pipeline de teselas de mapa

## El producto

Una app de navegación dibuja el tráfico en directo en su mapa: las carreteras coloreadas según lo rápido que van los coches. Los colores llegan como teselas de mapa, pequeñas imágenes cuadradas, una por cada trozo del mapa en cada nivel de zoom. Cada 10 minutos un trabajo de Cómputo por lotes vuelve a renderizar la capa de tráfico con las últimas lecturas de velocidad y escribe las teselas nuevas en un bucket de Almacenamiento de objetos (Amazon S3). Las apps de mapas piden las teselas que necesitan cuando los usuarios mueven el mapa y hacen zoom.

El renderizado divide el mapa en 1000 celdas, una tarea por celda. Las celdas no son iguales: una celda es tanto trabajo como carreteras tiene, y una ciudad densa tiene muchas más carreteras que el campo. La celda de la ciudad más densa es alrededor del 13 % de todo el renderizado.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Tráfico de teselas | 500 cargas de teselas/s |
| Latencia p95 (una carga de tesela) | 250 ms o menos |
| Renderizado | 2700 segundos-ejecutor en 1000 tareas sesgadas, que empiezan en 0 s |
| Plazo del renderizado | las teselas nuevas están todas escritas en 300 s desde que empieza el renderizado |
| Disponibilidad | 99,9 % o más |
| Errores | 0,1 % o menos |
| Presupuesto | 5650 $ al mes |

## El tráfico

- **Una app de mapas carga una tesela de tráfico** (todas las peticiones). La petición puede pasar por una CDN y lee una tesela (unos 20 KB) del Almacenamiento de objetos. El mapa tiene unas 200 000 teselas en uso, y su popularidad es muy desigual: los centros de las ciudades en los niveles de zoom habituales se cargan todo el tiempo, las zonas remotas muy pocas veces. Las teselas cambian con cada renderizado, así que una CDN puede guardar una tesela como mucho un intervalo de renderizado: deja su TTL en 600 s o menos.
- **Renderizar las teselas de la capa de tráfico** (un trabajo). Empieza en 0 s y se divide en 1000 tareas, una por celda. La celda más densa son unos 360 segundos-ejecutor de trabajo, la siguiente más o menos la mitad, y la mayoría de las celdas tarda menos de 2 s. Cada tarea espera a un ejecutor libre, lo ocupa durante su trabajo (cada ejecución varía un poco, hasta unas 1,5 veces en el peor caso, más la sobrecarga por tarea), y luego escribe sus teselas en el Almacenamiento de objetos. El trabajo termina cuando termina su última tarea.

Un nodo de Cómputo por lotes tiene 4 vCPU, así que deja "Ejecutores por nodo" en 4: lo que dimensionas es el número de nodos. Una tarea corre en un solo ejecutor: más ejecutores nunca acortan una tarea concreta. "Salting (dividir tareas calientes)" divide cada una del 1 % de tareas más grandes en ese número de piezas iguales que corren en ejecutores distintos.

Un nodo de Cómputo por lotes cuesta 175 $ al mes. Una CDN cuesta 1 $ por millón de peticiones y 0,085 $ por GB que envía a los clientes; el Almacenamiento de objetos, 0,40 $ por millón de lecturas y 0,09 $ por GB que los clientes leen directamente. Los precios son los precios didácticos del registro.

## Las pruebas

Cada prueba ejecuta un renderizado mientras las apps de mapas cargan teselas.

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Un renderizado normal, con tráfico del mapa**: el tráfico de arriba.

Hay una prueba más oculta, de la que solo ves el nombre: **El bucket de teselas va lento: cada lectura tarda 300 ms más**. Tu diseño tiene que pasar las dos.
