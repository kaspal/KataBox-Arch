## 1

Cuenta oleadas. Un entrenamiento tarda unos 500 s, y uno lento casi 900 s. ¿Cuántas GPU necesitas para que todos los entrenamientos empiecen a la vez, y cuántas GPU bajo demanda paga el presupuesto? Después pregúntate qué le pasa a un entrenamiento que va por el 80 % cuando te quitan su GPU spot.

## 2

Sin checkpoints, cada entrenamiento en una GPU spot reclamada pierde todo lo que había hecho y tiene que volver a empezar desde cero a altas horas de la noche. Con checkpoints pierde como mucho una décima parte. Pero los checkpoints no sirven si no queda ninguna GPU donde reanudar: cuando se agotan las spot, solo siguen trabajando tus GPU bajo demanda. Ten las suficientes para terminar el último tramo de los entrenamientos reclamados antes del plazo, y pon el resto en spot.

## 3

Usa una tarjeta SageMaker Training con 60 instancias, "Proporción spot" 75 % y "Checkpoints" activado, conectada a un bucket de Amazon S3. Eso son 15 GPU bajo demanda y 45 GPU spot.
