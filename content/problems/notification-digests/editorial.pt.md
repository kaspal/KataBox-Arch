# Solução comentada

## Para onde vai o tempo

Cada resumo custa a um executor 0,3 s de montagem mais os 200 ms do card Batch para iniciar a tarefa: 0,5 segundo de executor, ou 15.000 para a manhã inteira. Essa parte é sua: mais executores a terminam mais cedo. Com 48 executores ela leva um pouco mais de 310 s, cerca de metade da janela de 600 s.

Enviar é outro tipo de trabalho. O provedor leva cerca de 150 ms na mediana e até 1 s na cauda, e quem faz a chamada fica parado até ele responder. Se a tarefa faz a chamada, o executor espera, e a espera é definida pelo provedor, não por você. Em uma manhã lenta essa espera cresce, e cada uma das 30.000 tarefas a carrega.

Então a questão não é quão rápido você consegue montar, mas quem faz a espera.

## O design de referência

Um Scheduler cron inicia o job às 6:50 em um card Batch Apache Spark on Amazon EMR com 12 instâncias, 48 executores. Cada tarefa lê as notificações do usuário do PostgreSQL, monta o resumo e o publica em uma fila RabbitMQ: o executor fica livre de novo assim que a fila recebe a mensagem. 3 Celery Workers com concorrência 16 e um Tempo de serviço de 10 ms, 48 slots no total, pegam os resumos da fila e chamam o provedor de e-mail. Custa cerca de US$ 2.660 por mês: US$ 2.100 pelo card Batch, US$ 260 pelo PostgreSQL, US$ 210 pelos Workers, US$ 70 pela fila e US$ 20 pelo Scheduler.

"Uma manhã comum" roda por 700 s. O último resumo é enviado cerca de 320 s depois do início do job, cerca de metade do prazo, sem erros e nada perdido. Os Workers ficam cerca de 20% ocupados.

"O provedor de e-mail está lento esta manhã" soma 300 ms a cada chamada que o provedor responde. Os montadores não percebem: eles nunca esperam o provedor. Os Workers fazem a espera, agora cerca de 47% ocupados, e ainda acompanham os mais ou menos 95 resumos por segundo que os montadores lhes entregam. O último resumo sai cerca de 329 s depois do início.

As props alteradas em relação aos padrões, e por quê:
- **Instâncias do Batch 12** (padrão 4). Montar são 15.000 segundos de executor. Com as 4 instâncias padrão, 16 executores, o job nem termina dentro dos 700 s do teste. Com 8 instâncias ele termina em cerca de 481 s: dentro de 600 s, mas com pouca folga. 12 dá cerca de metade da janela como margem.
- **Concorrência dos Workers 16 e 3 instâncias**. Um remetente passa quase todo o tempo esperando o provedor, então os slots são baratos: concorrência até 8 vezes o padrão não custa nada a mais neste modelo de preços. 48 slots acompanham os montadores mesmo quando toda chamada leva 300 ms a mais, e ficam longe das 200 chamadas por segundo do provedor.
- **Tempo de serviço dos Workers 10 ms** (padrão 100 ms). Entregar um resumo pronto ao provedor é pouco trabalho; o padrão faria cada envio parecer dez vezes mais pesado do que é.

Há um desafio de custo para este problema: existe um design que passa nos dois testes a cerca de 65% do custo da referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa o mesmo card Batch de 12 instâncias, mas cada tarefa envia o próprio resumo: monta, depois chama o provedor, depois termina. Custa cerca de US$ 2.380 por mês, um pouco menos que a referência, já que não tem fila nem Workers. Em "Uma manhã comum" ela passa: o último resumo sai cerca de 452 s depois do início. Cada tarefa agora segura seu executor por cerca de 0,72 s em vez de 0,5 s, porque o executor espera o provedor.

Na manhã lenta cada tarefa espera cerca de 300 ms a mais, cerca de 1,02 s no total. 30.000 tarefas em 48 executores agora precisam de cerca de 640 s, e o job perde as 7:00. O card Batch fica cerca de 91% ocupado, quase tudo esperando.

Adicionar instâncias a colocaria de volta dentro do prazo, mas cada instância Batch custa US$ 175 por mês para esperar o servidor de outra pessoa. A questão é esta: dê a cada tipo de trabalho o slot que ele merece. Executores caros montam; slots de Worker baratos esperam o provedor; uma fila entre eles significa que um provedor lento só deixa o envio mais lento, e o envio tem folga de sobra.

## O que o simulador deixa de fora

Um job de resumos real lê as notificações em massa, uma partição de usuários por tarefa, e um provedor de e-mail costuma oferecer um envio em lote que aceita muitas mensagens em uma chamada. Aqui cada tarefa é um resumo e cada envio é uma chamada. Bounces, cancelamentos de inscrição, fusos horários (a maioria dos apps envia às 7:00 no horário local, em ondas) e as filas do próprio provedor não são simulados. Um cluster Batch real também costuma ser iniciado para o job e desligado depois dele; este modelo de preços cobra suas instâncias pelo mês inteiro.

## Coisas para testar

- Remova a fila da referência para que os montadores enviem os próprios resumos, e rode os dois testes. Compare os horários de término.
- Baixe a concorrência dos Workers para 8 (24 slots) e rode a manhã lenta. Quem vira o gargalo?
- Defina o card Batch com 8 instâncias. Quão perto do prazo o job termina em cada manhã?
