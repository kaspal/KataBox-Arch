## 1

Cada clique vira uma escrita em um contador. Quantas escritas por segundo são, e o que acontece com esse número quando os cliques chegam várias vezes mais rápido por alguns segundos?

## 2

Um incremento é um trabalho minúsculo. Um armazenamento que mantém os contadores em memória faz isso em uma fração de milissegundo, enquanto uma escrita em banco de dados leva alguns milissegundos e o banco tem um número fixo de vagas; um agregador esperando um banco ocupado segura a vaga o tempo todo. Conte também as partições do stream: cada uma entrega um clique por vez, então juntas elas limitam a velocidade com que os cliques são contados. Deixe folga para quatro vezes o tráfego por alguns segundos.

## 3

Mantenha os contadores em um Cache Redis com um TTL longo, como um dia (86.400 s), e leia os totais dele também. Dê ao stream Kafka cerca de 128 partições e dê aos Aggregators o mesmo número de vagas: 16 instâncias Celery com a concorrência padrão de 8.
