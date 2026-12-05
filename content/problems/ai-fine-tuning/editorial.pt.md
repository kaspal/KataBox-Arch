# Solução comentada

## Para onde vai a carga

Todos os números estão em tempo simulado (36 vezes mais curto que o tempo real). A preparação de dados é pequena: 40 tarefas de 30 segundos-executor. O treino é a noite: 40 tarefas de 200 segundos-GPU, 8.000 no total, e uma tarefa não pode ser dividida. Com 40 GPUs, todas as tarefas começam de uma vez, e o trabalho dura o mesmo que a sua tarefa mais lenta: cerca de 264 s em uma noite tranquila, o que deixa cerca de 186 s do prazo de 450 s. Com 20 GPUs, metade das tarefas espera a outra metade, e duas rodadas de cerca de 200 s ou mais não cabem.

O teste oculto, "A região fica sem GPUs spot no fim do treino", toma todos os executores spot de todos os cards de Batch Compute aos 330 s, 180 s depois do início do treino, e os devolve 40 s depois. A maioria das tarefas está entre 70% e 90% pronta quando para.

Isso muda qual seguro funciona. Em uma retomada comum, parte da capacidade spot vai embora, e GPUs spot de reserva deixam as tarefas interrompidas recomeçarem na hora. Aqui o grupo inteiro vai embora: 40 GPUs spot ou 80, não sobra nenhuma, e toda tarefa espera os 40 s. O que decide a noite é quanto trabalho cada tarefa precisa refazer quando as GPUs voltam: tudo, ou a parte desde o seu último checkpoint.

## O design de referência

Um card de Apache Spark no Amazon EMR com os valores padrão (4 nós, 16 executores) roda a preparação de dados, conectado com Query a um NoSQL Store DynamoDB (as conversas) e a um card de Object Storage Amazon S3 (os conjuntos de treino). Um card de SageMaker Training com 40 instâncias, "Parcela spot" em 100% e "Checkpoints" ligado roda o treino, conectado com Query ao card do S3 e a um SQL Database PostgreSQL (o registro de modelos).

Três props mudam no card de treino, cada uma por causa da linha do tempo:

- **40 instâncias**: uma GPU por adaptador, então nenhuma tarefa espera outra.
- **Parcela spot 100%**: GPUs sob demanda custariam cerca de US$ 42.121 por mês pelas mesmas 40, acima do orçamento.
- **Checkpoints ligado**: uma tarefa interrompida tarde mantém a sua última marca de 10%.

Custa cerca de US$ 15.367 por mês: US$ 14.406 pelas 40 GPUs spot (US$ 360,15 cada), US$ 700 pelos nós de Spark, US$ 260 pelo PostgreSQL e US$ 1 pelo S3. Em uma noite tranquila, a preparação de dados termina em cerca de 103 s e o treino em cerca de 264 s após o seu início.

Quando a região fica seca, toda tarefa para aos 180 s do treino e mantém o seu último checkpoint, entre 60% e 90% do trabalho. Aos 220 s as GPUs voltam e cada tarefa termina os seus últimos 10% a 40%. O treino termina cerca de 328 s após o seu início, dentro do prazo de 450 s.

Menos GPUs não cabem: 36 GPUs spot com checkpoints (US$ 13.926) deixam quatro tarefas atrás das outras, e essas perdem o prazo no teste oculto. 44 passam, por US$ 16.808, sem mudar a resposta.

O treino precisa de GPUs: o trabalho de treino é marcado como trabalho de GPU, então em um card de Batch sem GPUs (um cluster Apache Spark, por exemplo) cada tarefa leva 30 vezes mais e o treino perde o prazo. Um cluster barato de CPU não substitui o card de SageMaker Training.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline com o treino em 40 GPUs spot e sem checkpoints. Custa os mesmos US$ 15.367 e passa em "Uma noite tranquila" nos mesmos 264 s.

Quando o grupo spot seca aos 180 s, toda tarefa jogou o seu trabalho fora. Aos 220 s as GPUs voltam e as 40 tarefas recomeçam do zero, 200 s ou mais cada. O treino termina cerca de 521 s após o seu início, 71 s depois do prazo.

As correções de sempre para spot não chegam a isso. 80 GPUs spot sem checkpoints (US$ 29.773, acima do orçamento) perdem todas as 80 e falham da mesma forma. Metade sob demanda sem checkpoints (40 GPUs com "Parcela spot" em 50%, US$ 28.744, acima do orçamento) ainda recomeça metade das tarefas do zero e perde o prazo. Tudo sob demanda cumpre, por US$ 42.121. Só os checkpoints cumprem o prazo e o orçamento ao mesmo tempo.

A questão é esta: capacidade spot de reserva protege contra perder parte do grupo; checkpoints protegem contra perder o grupo inteiro. Tarefas longas de GPU em spot precisam de checkpoints, porque o progresso de uma tarefa interrompida é a única coisa que nenhuma quantidade de capacidade consegue devolver.

## O que o simulador deixa de fora

O tempo é reduzido 36 vezes; o que importa são as proporções entre o tempo das tarefas, a queda e o prazo. O treino é modelado como tarefas independentes de tempo de GPU: os 40 adaptadores não conversam entre si, e a qualidade do modelo, a taxa de aprendizado e o efeito de recomeçar de um checkpoint no treino não são simulados. Gravar um checkpoint aqui é de graça; um real leva tempo e armazenamento. Retomadas spot reais dão um aviso de dois minutos, e o treino spot gerenciado do SageMaker pode esperar por capacidade até um limite que você define; aqui é o teste que decide quando as GPUs voltam. O trabalho de treino começa em 150 s quer a preparação de dados tenha terminado ou não; em um pipeline real, um workflow o iniciaria quando a preparação terminasse. O spot custa um valor fixo de 35% do sob demanda. Quanto mais devagar uma CPU roda o treino (30 vezes) é uma escolha de modelagem. O custo mensal supõe que os cards rodam o mês inteiro; um pipeline noturno real paga só pelas horas em que roda.

## Coisas para testar

- Desligue "Checkpoints" na referência e rode o teste oculto. Compare 220 s + 200 s com o prazo.
- Dê 80 GPUs spot à primeira tentativa e rode o teste oculto de novo. Por que elas não ajudam?
- Coloque o card de treino em 36 instâncias com checkpoints e conte as tarefas que esperam.
