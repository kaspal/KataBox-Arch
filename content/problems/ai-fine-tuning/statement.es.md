# Pipeline de ajuste fino

## El producto

Tu empresa vende un asistente de soporte a 40 clientes empresariales, y cada cliente tiene su propio adaptador pequeño: un ajuste fino LoRA del modelo base con las conversaciones de soporte de ese cliente. Cada noche un pipeline renueva los 40 adaptadores. Primero, un trabajo de preparación de datos lee las conversaciones del día del almacén de conversaciones, quita los datos personales, elimina duplicados, las tokeniza y escribe un conjunto de entrenamiento por cliente en el Almacenamiento de objetos. Después, un trabajo de entrenamiento ajusta un adaptador por cliente, una GPU cada uno, en Amazon SageMaker Training, lee su conjunto de entrenamiento y registra el adaptador terminado en el registro de modelos. Los asistentes de la mañana cargan los adaptadores nuevos, así que el entrenamiento tiene que terminar a tiempo.

Las GPU son la factura. El equipo quiere el entrenamiento en capacidad spot gestionada, que cuesta alrededor de un tercio de la bajo demanda. El precio del spot es que la nube puede recuperarla, y en una noche con mucha demanda una región puede quedarse sin GPU spot del todo durante un rato.

**Tiempo a escala.** La noche real son minutos en el simulador: el tiempo se reduce 36 veces, así que 1 segundo simulado representa 36 segundos reales. Todos los números de abajo están en tiempo simulado.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Preparación de datos | 40 tareas de 30 segundos-ejecutor cada una, empezando a los 0 s |
| Entrenamiento | 40 tareas de 200 segundos-GPU cada una, empezando a los 150 s |
| Plazo | cada trabajo termina antes de 450 s desde su propio inicio |
| Errores | 0,1 % o menos |
| Presupuesto | 20 000 $ al mes |

El coste mensual es lo que costarían las tarjetas si funcionaran todo el mes, la misma regla que en todos los demás problemas. Un nodo de Cómputo por lotes del sabor SageMaker Training es una instancia con GPU (una máquina de clase ml.g5.xlarge, "Ejecutores por nodo" 1) a 1029 $ al mes bajo demanda; la parte que marca "Proporción spot" va en capacidad spot al 35 % de ese precio, 360,15 $ al mes al 100 %. Un nodo de Apache Spark en Amazon EMR cuesta 175 $ al mes y ejecuta 4 ejecutores. Los precios son los precios didácticos del registro.

## El tráfico

- **Preparar los datos de entrenamiento de esta noche** (un trabajo). Empieza a los 0 s y se divide en 40 tareas, una por cliente. Cada tarea espera un ejecutor libre, lo ocupa durante su trabajo (cada ejecución varía un poco, hasta unas 1,5 veces en el peor caso, más la sobrecarga por tarea), y después lee el almacén de conversaciones (un Almacén NoSQL) y escribe su conjunto de entrenamiento en el Almacenamiento de objetos.
- **Ajustar un adaptador por cliente** (un trabajo). Empieza a los 150 s y se divide en 40 tareas de 200 segundos-GPU, una por cliente (unas 2 horas reales en una GPU). Cada tarea ocupa una GPU, y después lee su conjunto de entrenamiento del Almacenamiento de objetos y escribe el registro del adaptador en el registro de modelos (una Base de datos SQL). Una tarea no se puede repartir entre varias GPU.

Cuando la nube recupera capacidad spot, esa parte de los ejecutores spot de la tarjeta desaparece hasta que la capacidad vuelve, y la misma parte de sus tareas en marcha se detiene y vuelve a empezar. Los ejecutores bajo demanda nunca se recuperan. Sin checkpoints, una tarea detenida vuelve a empezar desde cero. Con "Checkpoints" activado, vuelve a empezar desde su último checkpoint (uno cada 10 % de la tarea), guardado en el almacenamiento del trabajo.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche tranquila**: los dos trabajos se ejecutan sin interrupciones.

Hay una prueba oculta más, y solo ves su nombre: **La región se queda sin GPU spot al final del entrenamiento**. Tu diseño tiene que pasar las dos.
