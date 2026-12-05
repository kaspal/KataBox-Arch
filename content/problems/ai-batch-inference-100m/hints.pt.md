## 1

Calcule a linha do tempo de uma tarefa. Uma tarefa leva cerca de 300 s, e o prazo é de 600 s. Se uma tarefa é interrompida aos 240 s de execução e precisa começar do zero, quando ela termina, no mínimo? Agora pense em uma tarefa interrompida aos 60 s, quando metade dos executores sumiu e todos os que restam estão ocupados.

## 2

Duas coisas dão errado, e elas precisam de duas correções diferentes. Uma interrupção tardia joga fora quase o trabalho de uma tarefa inteira: "Checkpoints" no card de Batch Compute o preservam, então uma tarefa interrompida só refaz os seus últimos 10%. Uma interrupção cedo leva metade dos executores pelo resto da noite: se o que sobra é menos que as 100 tarefas, algumas tarefas esperam outra terminar e depois precisam de uma execução inteira só para elas. Dimensione o cluster para que metade dele ainda comporte todas as tarefas. Nós spot de reserva são baratos: com "Parcela spot" em 100%, um nó custa US$ 61,25 por mês, cerca de um terço de um sob demanda.

## 3

Card de Batch Compute Apache Spark no Amazon EMR com 50 instâncias, 4 executores por nó (200 executores), "Parcela spot" em 100% e "Checkpoints" ligado, conectado com Query a um card de Object Storage Amazon S3.
