## 1

Los tarballs no cambian nunca, y las listas de versiones cambian con cada publicación. ¿Hay que cachear las dos cosas igual?

## 2

Pon los tarballs detrás de una CDN: una copia en el borde nunca puede quedar obsoleta. Para las listas de versiones, una Cache es rápida, pero una copia cache-aside sigue vieja hasta que se acaba su TTL. ¿Y si la propia publicación pusiera la lista nueva en la Cache?

## 3

Manda las descargas por CloudFront hasta S3. Pon un Load Balancer delante de dos App Servers Go: la Registry API lee una Cache Redis y después PostgreSQL; la Publish API escribe en S3, después en PostgreSQL y después en el mismo Redis. Como cada publicación reescribe su propia entrada, el TTL ya no decide la frescura, y puedes subirlo a una hora.
