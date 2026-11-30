# Editorial

## Adónde van el tiempo y el dinero

Aquí el tiempo está reducido: un segundo simulado representa 30 segundos reales, un entrenamiento de unos 500 s unas 4 horas de GPU, y el plazo de 1300 s una noche de 11 horas.

Empieza por el plazo. Un entrenamiento tarda unos 500 s, y el más lento de 60 casi 900 s. Dos entrenamientos seguidos en una GPU tardan 1000 s en el mejor caso y a menudo más de 1300 s, así que en la práctica cada entrenamiento necesita su propia GPU desde el principio: 60 GPU, una sola oleada, terminada en unos 900 s.

Después el dinero. 60 GPU bajo demanda cuestan 61 740 $ al mes, muy por encima del presupuesto de 38 000 $. Menos GPU bajo demanda significan dos oleadas, e incluso 38 GPU (39 102 $, también por encima del presupuesto) terminaron en unos 1170 s en una prueba y pasaron de 1300 s en otra: la segunda oleada depende de lo lenta que fue la primera. Solo con GPU bajo demanda no cabe. Las GPU spot cuestan el 35 % del precio, así que la pregunta es qué parte del clúster poner en spot, y qué mantiene el plazo cuando te quitan GPU spot.

Las pruebas ocultas responden desde dos lados. "Te quitan la mitad de las GPU spot al principio de la noche" se lleva la mitad en el segundo 300, cuando los entrenamientos van más o menos por el 60 %, y no las devuelve. "Las GPU spot se agotan para el resto de la noche" se lleva todas las GPU spot en el segundo 450, cuando la mayoría de los entrenamientos va más o menos por el 90 %.

## El diseño de referencia

Una tarjeta SageMaker Training con 60 instancias, "Proporción spot" 75 % y "Checkpoints" activado, conectada a un bucket de Amazon S3: 15 GPU bajo demanda y 45 GPU spot. Cuesta unos 31 642 $ al mes: unos 15 435 $ por las GPU bajo demanda y 16 200 $ por las spot, el 83 % del presupuesto.

En una noche tranquila los 60 entrenamientos empiezan a la vez y el trabajo termina hacia los 892 s.

Cuando te quitan la mitad de las GPU spot en el segundo 300, unos 22 entrenamientos pierden su GPU. Con checkpoints cada uno conserva su avance hasta su último 10 % guardado, así que solo necesita unos 200 s más. Los entrenamientos esperan a que queden libres las primeras GPU y terminan allí. El trabajo termina hacia los 942 s.

Cuando se van todas las GPU spot en el segundo 450, 45 entrenamientos se paran hacia el 90 % y se reanudan desde su último checkpoint. Solo quedan las 15 GPU bajo demanda. Cada una termina primero su propio entrenamiento y después toma el último tramo de los entrenamientos parados, unos tres cada una, de unos 50 a 100 s cada uno. El trabajo termina hacia los 850 s.

En 20 semillas los finales más lentos fueron 928 s, 963 s y 977 s: en el peor caso, alrededor del 75 % del plazo.

Cada cambio respecto a un valor por defecto tiene un motivo:
- **60 instancias**: una GPU por entrenamiento, para que en una noche tranquila nada espere a una segunda oleada.
- **"Checkpoints" activado**: sin ellos, las spot solo son seguras si nunca te quitan nada. Aquí no cuesta nada.
- **"Proporción spot" 75 %**: tanto spot como permite la peor noche. Las GPU bajo demanda son la base que sigue trabajando cuando se agotan las spot, y 15 pueden terminar a tiempo el último 10 % a 20 % de los 45 entrenamientos parados. Con "Proporción spot" 90 % (6 GPU bajo demanda) la misma prueba terminó hacia los 1202 s en su primera semilla, demasiado cerca del plazo para fiarse.

## Por qué falla el primer intento

Un primer intento habitual pone todo en spot para ahorrar: las mismas 60 instancias con "Proporción spot" 100 % y sin checkpoints. Cuesta unos 21 610 $ y pasa "Una noche tranquila" hacia los 892 s.

Cuando se agotan las GPU spot en el segundo 450, cada entrenamiento que no había terminado se para, y no queda ninguna GPU donde ejecutarlo: el trabajo no termina nunca. Los checkpoints solos no lo arreglan: con "Checkpoints" activado y todavía 100 % spot, los entrenamientos conservan su avance pero siguen sin sitio donde reanudarse, y el trabajo tampoco termina. Ni siquiera 120 GPU spot ayudan: un entrenamiento dura más que los 450 s que pasan antes de que se agoten las spot.

Cuando te quitan la mitad de las GPU spot, los 30 entrenamientos parados del primer intento vuelven a empezar desde cero cuando terminan los demás: unos 1230 s en la primera semilla, y por encima del plazo en 8 de 20 semillas.

Al revés, GPU bajo demanda sin checkpoints: mitad bajo demanda y mitad spot supera las dos pruebas ocultas (la prueba de las spot agotadas termina hacia los 1089 s), pero cuesta 41 670 $, por encima del presupuesto. Los checkpoints son lo que te deja bajar la parte bajo demanda a una cuarta parte.

La idea es esta: la capacidad spot es trabajo barato que puede pararse en cualquier momento. Los checkpoints hacen que una parada cueste minutos en lugar del entrenamiento entero, y una base bajo demanda asegura que algo sigue en marcha cuando las spot desaparecen. Dimensiona la base para el trabajo que queda cuando desaparecen las spot, no para todo el trabajo, y pon todo lo demás en spot.

## Compromisos

- **Dónde cae la parada decide la base.** Que las spot se agoten cuando los entrenamientos van por el 90 % deja poco trabajo por entrenamiento para las GPU bajo demanda. Si se agotaran al principio de la noche, la base tendría que hacer casi todo, y el diseño más barato sería muy distinto. Mira cómo se ha comportado de verdad tu capacidad spot antes de dimensionar la base.
- **El coste del checkpoint.** Un checkpoint real escribe el estado del modelo en el almacenamiento y pausa el entrenamiento un momento; hacer uno cada 10 % es barato para un entrenamiento de 4 horas. El simulador no lo cobra.
- **Más spot que entrenamientos** no ayuda: un entrenamiento usa una GPU, así que las GPU de sobra solo importan después de una reclamación, y solo si no son spot.

## Lo que el simulador deja fuera

El simulador cobra cada GPU por mes, como si el clúster estuviera reservado para ti, mientras que SageMaker Training real cobra por segundo de cada entrenamiento; el precio spot del 35 % se aplica igual en los dos casos, así que la comparación entre diseños se mantiene. Aquí una reclamación spot no avisa con dos minutos de antelación, y se guarda un checkpoint cada 10 % de un entrenamiento sin coste. Cuando vuelven las GPU spot, los clústeres reales pueden tener que esperar a conseguirlas; aquí la parte reclamada simplemente no está hasta que termina el caos de la prueba. No se simulan el entrenamiento en más de una GPU por modelo, la carga de datos ni la memoria de la GPU.

Los entrenamientos están marcados como trabajo de GPU, así que un clúster Spark de CPU, más barato, tarda 30 veces más por entrenamiento (una elección del modelo) y no llega al plazo: mantén SageMaker Training. Un entrenamiento como este necesita una GPU, así que el enunciado te pide mantener SageMaker Training.

## Para probar

- Desactiva "Checkpoints" en la referencia y ejecuta las dos pruebas ocultas. Compara el final del trabajo con el plazo de 1300 s.
- Pon "Proporción spot" en 100 % con checkpoints y ejecuta "Las GPU spot se agotan para el resto de la noche". Mira los entrenamientos que no tienen dónde reanudarse.
- Pon "Proporción spot" en 90 % y ejecuta la misma prueba. Mira lo cerca que se queda el trabajo del plazo.
