## 1

Um banco de dados particionado espalha suas chaves pelas partições, mas cada chave vive em exatamente uma delas. O que acontece quando uma chave recebe quase metade de todo o tráfego? Mais partições ajudariam essa chave?

## 2

O contador do post quente precisa de um lugar cuja capacidade não seja dividida por chave: um armazenamento em memória, onde uma chave pode usar o card inteiro. Grave os contadores lá a partir dos consumidores do stream, e leia as contagens do mesmo lugar, porque as leituras do post quente são tão concentradas quanto as curtidas dele. Depois dimensione o stream: ele entrega uma mensagem por partição de cada vez, então as partições limitam quantas curtidas são contadas ao mesmo tempo.

## 3

Coloque um AWS ALB na frente de 5 App Servers Go que publicam cada curtida em um stream Kafka com 32 partições. 4 workers Celery com 1 ms de trabalho por curtida (32 slots, um por partição) o consomem e gravam o contador em um Cache Redis usado como armazenamento, com um TTL de 86.400 s. Os App Servers leem as contagens do mesmo Redis. Nenhum banco de dados é necessário para os contadores.
