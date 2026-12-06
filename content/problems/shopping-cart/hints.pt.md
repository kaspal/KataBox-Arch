## 1

Em uma tarde normal, um punhado de instâncias do app basta. Em um dia grande, o grupo de autoscaling adiciona mais. O que mais cresce cada vez que ele adiciona uma?

## 2

Cada vaga do app que fala diretamente com o PostgreSQL mantém uma conexão própria, então o banco de dados vê instâncias × concorrência conexões, e recusa tudo o que passar de 1.700. Um pool de conexões na frente do banco de dados mantém um conjunto fixo de conexões, não importa quantas instâncias do app existam, e no modo por transação ele empresta uma conexão só pela duração de uma transação.

## 3

Coloque um Connection Pooler PgBouncer entre os App Servers e o PostgreSQL, com Modo deixado em "Por transação" (o padrão) e Conexões com o banco de dados em cerca de 800. Mantenha os App Servers Spring Boot (Concorrência por instância 200) em um AWS Auto Scaling Group com Mínimo de instâncias 6, Máximo de instâncias 24 e Utilização-meta 60%. Um Cache Redis (8 GB, TTL 600 s) responde à maioria das visualizações de carrinho, e um PostgreSQL com 2 shards recebe as escritas.
