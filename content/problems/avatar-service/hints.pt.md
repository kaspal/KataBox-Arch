## 1

Quase toda requisição pede o mesmo arquivo pequeno que foi pedido um segundo antes, e ele só muda quando o dono envia um novo. O armazenamento de objetos precisa responder a cada uma delas?

## 2

O armazenamento de objetos tem um limite de quantas leituras serve ao mesmo tempo. Descubra quão ocupado ele fica em um dia normal, depois multiplique as leituras por 3,5. Coloque algo na frente dele que responda as leituras repetidas perto do usuário, para que só a primeira leitura de um avatar, e as raras, cheguem ao armazenamento.

## 3

Ligue o Client a uma CDN (CloudFront) para os avatares, com o S3 como origem, e mantenha um caminho separado para os uploads: Load Balancer, uma Upload API Go, uma Queue SQS e algumas instâncias de Celery Resizer (cerca de 4 com a concorrência padrão de 8). O TTL padrão da CDN serve: um avatar novo recebe um novo nome de arquivo, então uma cópia em cache nunca está errada.
