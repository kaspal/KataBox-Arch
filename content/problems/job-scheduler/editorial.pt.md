# Solução comentada

## Para onde vai a carga

A 100 jobs/s e cerca de 100 ms cada, o trabalho constante mantém cerca de 10 slots de Worker ocupados a cada momento. Isso é pouco. A dificuldade não é a média, mas os momentos em que demanda e capacidade deixam de combinar: quando os jobs chegam mais rápido do que os Workers conseguem rodá-los, ou quando não há Worker nenhum. O Scheduler nunca espera, então todo job que ele dispara precisa ser guardado em algum lugar até um Worker ficar livre. A Queue é esse lugar, e a profundidade dela decide se um minuto ruim significa jobs atrasados ou jobs perdidos. Atrasado é permitido. Perdido não.

## O design de referência

O Scheduler publica em uma Queue SQS com uma profundidade máxima de 1.000.000. Workers Celery a consomem, dentro de um grupo Autoscaling com um mínimo de 2, um máximo de 24, uma utilização-meta de 60% e um atraso para escalar de 10 segundos. Cada Worker grava o resultado no PostgreSQL, que aguenta 100 escritas pequenas por segundo com facilidade.

Isso custa cerca de US$ 838 por mês. Em uma hora normal o tempo p95 até a conclusão é de cerca de 0,3 s. Quando o pool de workers inteiro cai por 20 segundos, os jobs se acumulam na Queue, nenhum se perde, e o p95 sobe para cerca de 19 s enquanto a fila acumulada esvazia. À meia-noite, quando chegam 10 vezes os jobs por 10 segundos, a Queue absorve a rajada, o grupo escala, e o p95 chega a cerca de 24 s. Os dois testes ocultos permitem um p95 de até 40 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa uma Queue RabbitMQ com uma profundidade máxima de 1.000 e 2 Workers fixos. Em uma hora normal está tudo bem. Quando o pool se perde por 20 segundos a partir dos 20 s, chegam cerca de 2.000 jobs sem ninguém para pegá-los. A Queue enche em 1.000, e cerca de 970 jobs são recusados e perdidos. À meia-noite os 2 Workers não conseguem acompanhar 1.000 jobs por segundo, a Queue enche de novo, e cerca de 7.800 jobs se perdem.

## Coisas para testar

- Mantenha o grupo Autoscaling mas volte a profundidade máxima para 1.000. Qual teste ainda perde jobs?
- Aumente o atraso para escalar para 30 segundos e observe o p95 à meia-noite.
- Reduza o máximo para 8 instâncias e veja quanto tempo a fila acumulada da meia-noite leva para esvaziar.
