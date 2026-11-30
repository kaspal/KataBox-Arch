# Entrenar con GPU spot (checkpoints)

## El producto

Tu empresa da a cada uno de sus 60 clientes más grandes un modelo entrenado con los datos de ese cliente: una previsión de demanda, reentrenada cada noche con las ventas nuevas del día. Cada modelo se entrena en una GPU durante unas 4 horas. Los modelos nuevos tienen que estar listos a las 6 de la mañana, cuando entran los planificadores de los clientes. Las GPU son toda la factura, y el equipo de finanzas ha fijado un presupuesto que no se puede cumplir solo con GPU bajo demanda. Las GPU spot cuestan más o menos un tercio, pero la nube puede quitártelas en cualquier momento, y algunas noches no queda ninguna.

**Tiempo a escala.** El simulador ejecuta unos 23 minutos, así que el tiempo está reducido: un segundo simulado representa 30 segundos reales. Un entrenamiento de unos 500 segundos de GPU aquí representa unas 4 horas de GPU, y el plazo de 1300 s representa una noche de unas 11 horas.

## Lo que debes cumplir

| Objetivo | Meta |
| --- | --- |
| Todos los modelos entrenados | como mucho 1300 s después del inicio del trabajo |
| Presupuesto | 38 000 $ al mes |

## El tráfico

- **Reentrenar esta noche el modelo de cada cliente**. Un trabajo empieza en el segundo 0: 60 entrenamientos, uno por cliente, cada uno de unos 500 segundos de GPU (la duración de un entrenamiento varía un poco de una noche a otra, y unos pocos tardan hasta unas 1,8 veces más). Cada entrenamiento lee los datos de su cliente del Almacenamiento de objetos y vuelve a escribir allí el modelo nuevo. Un entrenamiento ocupa una GPU de principio a fin; los que esperan una GPU hacen cola.

Dibuja el clúster como una tarjeta de Cómputo por lotes de tipo SageMaker Training, conectada a un bucket de Amazon S3. Cada instancia es una GPU (una ml.g5.xlarge, "Ejecutores por nodo" 1) y cuesta 1029 $ al mes bajo demanda. "Proporción spot" pone ese porcentaje de las instancias en GPU spot, que cuestan el 35 % del precio bajo demanda. Cuando la nube te quita una GPU spot, el entrenamiento que corría en ella vuelve a empezar en la siguiente GPU libre: desde el principio o, con "Checkpoints" activado, desde su último checkpoint guardado (uno cada 10 % del entrenamiento). El simulador también dejaría que una tarjeta de Spark ejecutara este trabajo en sus ejecutores de CPU; un entrenamiento real necesita una GPU, así que mantén el tipo SageMaker Training.

## Las pruebas

Una prueba es visible. Puedes ejecutarla tantas veces como quieras:

- **Una noche tranquila**: el trabajo de arriba, sin que te quiten ninguna GPU spot.

Hay dos pruebas ocultas más, y solo ves sus nombres: **Te quitan la mitad de las GPU spot al principio de la noche** y **Las GPU spot se agotan para el resto de la noche**. Tu diseño tiene que superar las tres.
