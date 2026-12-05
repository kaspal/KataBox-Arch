## 1

Em um dia normal o cluster dá conta, então a ordem da fila quase não importa. No dia de lançamento, os jobs urgentes pedem mais tempo de GPU do que o cluster tem. Quem deve esperar: o pesquisador que está travando um release, ou uma varredura que ninguém está acompanhando? E quantas GPUs só o trabalho urgente precisa quando um nó some?

## 2

Uma fila do tipo primeiro a entrar, primeiro a sair faz cada job urgente esperar atrás de todos os jobs em massa à frente dele, e quando o trabalho supera as GPUs essa pilha só cresce. Deixe a fila entregar primeiro os jobs urgentes, para que os jobs em massa fiquem só com as GPUs que sobram. Depois dimensione o cluster para a carga urgente no pico com um nó perdido, não para a carga média.

## 3

Mantenha os App Servers Go (2 instâncias) e uma Queue RabbitMQ com "Ao vivo antes do volume (prioridade)" ligado e um timeout de visibilidade de 60 s. Ligue-a com Consumir a 5 nós de GPU, cada um um Worker Celery com 8 Instâncias, "Concorrência por instância" 1 e um tempo de serviço de 2.000 ms.
