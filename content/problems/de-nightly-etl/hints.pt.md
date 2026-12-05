## 1

Um banco de dados atende dois leitores muito diferentes: o app, que lê um pedido pequeno de cada vez e precisa de uma resposta rápida, e a exportação, que lê páginas enormes o mais rápido que consegue. Calcule quantas conexões do banco de dados cada um mantém ocupadas. O que acontece com as leituras do app quando a parcela da exportação triplica?

## 2

A exportação só lê, e não precisa da escrita mais recente. Uma réplica de leitura tem os mesmos dados que o primário, então ela pode tirar essas leituras das mãos do primário. As escritas ainda precisam ir para o primário. Confira o que a configuração "Ler de" de um SQL Database faz com as leituras quando ele tem réplicas.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go ligados com Consulta a um SQL Database PostgreSQL (o primário). Um Airflow Scheduler publica em uma Queue RabbitMQ, e um Celery Worker (4 instâncias, concorrência por instância 64, tempo de serviço 2 ms) a consome e é ligado com Consulta a um segundo SQL Database PostgreSQL. Ligue o primário a esse segundo com Replicar, e deixe "Ler de" em "Primário e réplicas".
