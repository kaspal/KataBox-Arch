## 1

Empieza por la línea de tiempo del entrenamiento. Una tarea son 200 segundos-GPU, hasta unas 1,5 veces eso con el ruido, y el plazo es de 450 s. ¿Cuántas GPU necesitas para que ninguna tarea espere a otra? Después: si cada tarea se detiene a los 180 s y tiene que empezar desde cero, ¿cuándo puede terminar la última?

## 2

En la prueba oculta la región no tiene ninguna GPU spot durante un rato: se van todas las GPU spot, tengas las que tengas. La capacidad spot de sobra, el seguro habitual, no ayuda cuando desaparece todo el grupo. Dos salidas: GPU que nadie puede recuperar (mira la factura), o trabajo que no se tira. Los "Checkpoints" guardan la última marca del 10 % de cada tarea, así que una tarea detenida tarde rehace poco.

## 3

Una tarjeta de Cómputo por lotes Apache Spark en Amazon EMR con sus valores por defecto (4 nodos) para la preparación de datos, conectada con Consulta a un Almacén NoSQL DynamoDB y a una tarjeta de Almacenamiento de objetos Amazon S3. Una tarjeta de Cómputo por lotes SageMaker Training con 40 instancias, "Proporción spot" al 100 % y "Checkpoints" activado, conectada con Consulta a la tarjeta S3 y a una Base de datos SQL PostgreSQL para el registro de modelos.
