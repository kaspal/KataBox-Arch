## 1

Uma fila não faz o trabalho desaparecer; só o deixa esperar. O prazo se mantém enquanto o que se acumula na fila for resolvido antes de completar 30 segundos. Então faça duas perguntas: quantas exclusões os Workers conseguem ter em andamento ao mesmo tempo, e quantas o armazenamento mais lento consegue terminar por segundo?

## 2

Uma exclusão segura uma vaga de Worker durante as três escritas, cerca de meio segundo em um dia normal. Se as escritas da tabela do lago levarem 3 s a mais, cada exclusão segura a vaga sete vezes mais tempo, e você precisa de sete vezes as vagas para o mesmo tráfego. Separadamente, o Data warehouse termina no máximo "Concorrência por instância" ÷ 0,3 s exclusões por segundo por instância: conte quantas um pico traz. Você não precisa de espaço para o pico inteiro, só o bastante para que a fila acumulada se esvazie bem dentro do prazo.

## 3

Conecte o cliente web a App Servers Go (2 instâncias, o padrão), que publicam em uma Queue Amazon SQS com "Máximo de novas tentativas" em 8, conectada com Publicar a uma Fila de mensagens mortas. 8 Workers Celery (concorrência 8, 64 vagas) a consomem e escrevem em uma Tabela lakehouse Apache Iceberg, em um Data warehouse Snowflake com 2 instâncias e em um Armazenamento NoSQL DynamoDB.
