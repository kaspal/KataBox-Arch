# Solución comentada

## Adónde va la carga

Todos los números están en tiempo simulado (36 veces más corto que el real). La preparación de datos es pequeña: 40 tareas de 30 segundos-ejecutor. El entrenamiento es la noche: 40 tareas de 200 segundos-GPU, 8000 en total, y una tarea no se puede repartir. Con 40 GPU todas las tareas empiezan a la vez, y el trabajo dura lo que su tarea más lenta: unos 264 s en una noche tranquila, lo que deja unos 186 s de los 450 s de plazo. Con 20 GPU, la mitad de las tareas espera a la otra mitad, y dos rondas de unos 200 s o más no caben.

La prueba oculta, "La región se queda sin GPU spot al final del entrenamiento", quita todos los ejecutores spot de todas las tarjetas de Cómputo por lotes a los 330 s, 180 s después de empezar el entrenamiento, y los devuelve 40 s después. La mayoría de las tareas llevan entre el 70 % y el 90 % hecho cuando se detienen.

Eso cambia qué seguro funciona. En una recuperación normal se va parte de la capacidad spot, y las GPU spot de sobra permiten que las tareas detenidas vuelvan a empezar enseguida. Aquí se va todo el grupo: con 40 GPU spot o con 80 no queda ninguna, y todas las tareas esperan los 40 s. Lo que decide la noche es cuánto trabajo tiene que repetir cada tarea cuando vuelven las GPU: todo, o lo hecho desde su último checkpoint.

## El diseño de referencia

Una tarjeta Apache Spark en Amazon EMR con sus valores por defecto (4 nodos, 16 ejecutores) hace la preparación de datos, conectada con Consulta a un Almacén NoSQL DynamoDB (las conversaciones) y a una tarjeta de Almacenamiento de objetos Amazon S3 (los conjuntos de entrenamiento). Una tarjeta SageMaker Training con 40 instancias, "Proporción spot" al 100 % y "Checkpoints" activado hace el entrenamiento, conectada con Consulta a la tarjeta S3 y a una Base de datos SQL PostgreSQL (el registro de modelos).

Cambian tres propiedades de la tarjeta de entrenamiento, cada una por la línea de tiempo:

- **40 instancias**: una GPU por adaptador, para que ninguna tarea espere a otra.
- **Proporción spot al 100 %**: las GPU bajo demanda costarían unos 42 121 $ al mes por las mismas 40, por encima del presupuesto.
- **Checkpoints activado**: una tarea detenida tarde conserva su última marca del 10 %.

Cuesta unos 15 367 $ al mes: 14 406 $ de las 40 GPU spot (360,15 $ cada una), 700 $ de los nodos Spark, 260 $ de PostgreSQL y 1 $ de S3. En una noche tranquila la preparación de datos termina en unos 103 s y el entrenamiento en unos 264 s desde su inicio.

Cuando la región se queda sin spot, todas las tareas se detienen a los 180 s del entrenamiento y conservan su último checkpoint, entre el 60 % y el 90 % de su trabajo. A los 220 s vuelven las GPU y cada tarea termina su último 10 % a 40 %. El entrenamiento acaba unos 328 s después de su inicio, dentro del plazo de 450 s.

Menos GPU no caben: 36 GPU spot con checkpoints (13 926 $) dejan cuatro tareas detrás de las demás, y esas no llegan al plazo en la prueba oculta. 44 pasan, por 16 808 $, sin cambiar la respuesta.

El entrenamiento necesita GPU: el trabajo de entrenamiento está marcado como trabajo de GPU, así que en una tarjeta Batch sin GPU (un clúster Apache Spark, por ejemplo) cada tarea tarda 30 veces más y el entrenamiento no llega al plazo. Un clúster de CPU barato no puede sustituir a la tarjeta SageMaker Training.

## Por qué falla el primer intento

Un primer intento habitual es el mismo pipeline con el entrenamiento en 40 GPU spot y sin checkpoints. Cuesta los mismos 15 367 $ y pasa "Una noche tranquila" en los mismos 264 s.

Cuando el grupo spot se agota a los 180 s, todas las tareas han tirado su trabajo. A los 220 s vuelven las GPU y las 40 tareas empiezan otra vez desde cero, 200 s o más cada una. El entrenamiento acaba unos 521 s después de su inicio, 71 s pasado el plazo.

Los arreglos habituales del spot no llegan aquí. 80 GPU spot sin checkpoints (29 773 $, por encima del presupuesto) pierden las 80 y fallan igual. La mitad bajo demanda sin checkpoints (40 GPU con "Proporción spot" al 50 %, 28 744 $, por encima del presupuesto) sigue reiniciando la mitad de las tareas desde cero y no llega al plazo. Todo bajo demanda llega, por 42 121 $. Solo los checkpoints cumplen a la vez el plazo y el presupuesto.

La idea es esta: la capacidad spot de sobra asegura contra perder parte del grupo; los checkpoints aseguran contra perderlo entero. Las tareas largas de GPU en spot necesitan checkpoints, porque el progreso de una tarea detenida es lo único que ninguna cantidad de capacidad puede devolver.

## Lo que el simulador deja fuera

El tiempo se reduce 36 veces; lo que importa son las proporciones entre el tiempo de tarea, la caída y el plazo. El entrenamiento se modela como tareas independientes de tiempo de GPU: los 40 adaptadores no se comunican entre sí, y no se simulan la calidad del modelo, la tasa de aprendizaje ni lo que reanudar desde un checkpoint le hace al entrenamiento. Escribir un checkpoint aquí es gratis; uno real cuesta tiempo y almacenamiento. Las recuperaciones spot reales avisan con dos minutos, y el entrenamiento spot gestionado de SageMaker puede esperar capacidad hasta un límite que tú fijas; aquí la prueba decide cuándo vuelven las GPU. El trabajo de entrenamiento empieza a los 150 s tanto si la preparación de datos ha terminado como si no; en un pipeline real un flujo de trabajo lo lanzaría al terminar la preparación. El spot cuesta un 35 % fijo de la tarifa bajo demanda. Cuánto más lento entrena una CPU (30 veces) es una elección del modelo. El coste mensual supone que las tarjetas funcionan todo el mes; un pipeline nocturno real solo paga las horas que funciona.

## Cosas que probar

- Desactiva los "Checkpoints" de la referencia y ejecuta la prueba oculta. Compara 220 s + 200 s con el plazo.
- Dale al primer intento 80 GPU spot y vuelve a ejecutar la prueba oculta. ¿Por qué no ayudan?
- Pon la tarjeta de entrenamiento en 36 instancias con checkpoints y cuenta las tareas que esperan.
