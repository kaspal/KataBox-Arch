## 1
Dos preguntas muy distintas llegan al mismo almacén: «enséñame este perfil» y «¿a quién siguen las personas a las que sigo?». ¿Cuánto cuesta cada una, y qué almacén responde la segunda recorriendo en vez de haciendo joins?

## 2
Una consulta de amigos de amigos en SQL lee cada fila de seguimiento por el camino, así que tarda mucho más que una lectura de perfil, y una página de sugerencias más visitada lo multiplica. Una base de datos de grafos guarda los seguimientos de cada miembro junto al miembro y los recorre. Las visitas a perfiles son el grueso del tráfico y se concentran en unos pocos miembros famosos: guarda los perfiles y su número de seguidores en una caché en memoria, y escribe en ella el número nuevo cuando alguien sigue a alguien.

## 3
Pon un AWS ALB delante de 8 Go App Servers, una Redis Cache para los perfiles (cache-aside, con los seguimientos escritos también en ella) y una Base de datos de grafos Neo4j con 2 instancias como único almacén.
