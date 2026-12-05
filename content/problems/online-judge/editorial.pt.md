# Solução comentada

## Para onde vai a carga

A 40 submissões/s e cerca de 2 segundos cada, cerca de 80 submissões estão sendo julgadas a cada momento. Uma instância de Judge Worker roda 8 ao mesmo tempo, então uma tarde tranquila precisa de 10 instâncias só para acompanhar, e 12 deixam um pouco de folga. A Submit API quase não faz nada: coloca a submissão na Queue e retorna. Todo o custo real está nos juízes, e a latência que conta é o tempo até o veredito estar guardado. Sempre que os juízes ficam para trás, esse tempo é quase todo espera na Queue.

## O design de referência

Um Load Balancer distribui o tráfego por 2 servidores Go da Submit API. Eles publicam em uma Queue SQS com uma profundidade máxima de 1.000.000. Os Judge Workers a consomem, começando com 12 instâncias de 8 slots, dentro de um grupo Autoscaling com um mínimo de 12, um máximo de 80, uma utilização-meta de 60% e um atraso para escalar de 10 segundos. Cada veredito é gravado no PostgreSQL.

Isso custa cerca de US$ 1.918 por mês. Em uma tarde tranquila o p95 é de cerca de 5,7 s. Quando a competição começa, o tráfego sobe de 1 a 6 vezes ao longo do minuto, até 240 submissões por segundo; o grupo continua adicionando instâncias conforme a utilização sobe, e o p95 é de cerca de 21 s. Quando uma máquina do juiz cai, o card Judge Workers fica fora do ar por 20 segundos; as submissões esperam na Queue, nenhuma se perde, e o p95 é de cerca de 23 s. Os dois testes ocultos permitem um p95 de até 30 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline com 12 instâncias fixas e sem grupo Autoscaling. Uma tarde tranquila passa com um p95 perto de 6,5 s. Durante a competição, as submissões logo chegam mais rápido do que 96 slots conseguem julgá-las. Nada se perde, porque a Queue é profunda, mas a fila acumulada cresce a cada segundo, e o p95 chega a cerca de 53 s.

## Coisas para testar

- Aumente o atraso para escalar para 60 segundos e rode a competição de novo. Onde o p95 fica?
- Reduza o máximo para 30 instâncias e descubra se o grupo ainda acompanha.
- Reduza o mínimo para 4 e compare o p95 da tarde tranquila e o custo mensal.
