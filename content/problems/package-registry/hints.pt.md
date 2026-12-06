## 1

Tarballs nunca mudam, e listas de versões mudam a cada publicação. Os dois deveriam ir para cache do mesmo jeito?

## 2

Coloque os tarballs atrás de uma CDN: uma cópia na borda nunca fica desatualizada. Para as listas de versões, um Cache é rápido, mas uma cópia cache-aside fica velha até o TTL acabar. E se a própria publicação colocasse a lista nova no Cache?

## 3

Envie os downloads pelo CloudFront até o S3. Coloque um Load Balancer na frente de dois App Servers Go: a Registry API lê um Cache Redis, depois o PostgreSQL; a Publish API grava no S3, depois no PostgreSQL, depois no mesmo Redis. Como toda publicação reescreve a própria entrada, o TTL não decide mais a atualidade, e você pode aumentá-lo para uma hora.
