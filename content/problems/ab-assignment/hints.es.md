## 1

La variante de un usuario tiene que ser la misma en cada página que ve. ¿Significa eso que hay que guardarla en algún sitio y leerla 9800 veces por segundo? ¿Qué otra cosa da la misma respuesta para el mismo usuario cada vez?

## 2

Un hash del id del usuario y el id del experimento cae siempre en el mismo grupo, así que el App Server puede sacar la variante solo con las reglas del experimento, en memoria, sin ninguna llamada. Entonces ninguna base de datos está delante de cada página vista, y su carga y sus caídas dejan de importar. Las exposiciones son distintas: hay que guardarlas, pero pueden esperar, y el App Server no debería esperar a un almacén lento.

## 3

No des a los App Servers ninguna base de datos para las asignaciones, y entrega las reglas con una tarjeta Config de LaunchDarkly a su lado. 3 Go App Servers detrás de un AWS ALB aguantan el lanzamiento. Publica los lotes de exposiciones en un Stream Apache Kafka con 96 particiones, y haz que Kafka Connect (3 instancias con concurrencia 32) los escriba en una Lakehouse Table Apache Iceberg.
