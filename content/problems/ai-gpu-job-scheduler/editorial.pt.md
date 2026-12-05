# Solução comentada

## Para onde vai a carga

O tempo aqui está reduzido: um job de cerca de 2 s representa um real de cerca de 15 minutos, e o limite de 8 s, cerca de uma hora. A forma do problema é a mesma em qualquer escala.

Conte tempo de GPU, não jobs. No pico, 3 jobs urgentes por segundo seguram cada um uma GPU por cerca de 2 s, e 3 jobs em massa por segundo seguram cada um uma por cerca de 6 s. Então, em um dia normal, cerca de um quarto das GPUs ocupadas roda trabalho urgente e três quartos rodam trabalho em massa. Com 4 nós (32 GPUs) o cluster fica cerca de 80% ocupado: é para isso que serve um cluster compartilhado, e ele dá conta.

O dia de lançamento multiplica os jobs urgentes por quatro. Só o trabalho urgente agora precisa de mais ou menos tantas GPUs quanto toda a carga normal precisava, cerca de 25, e com os jobs em massa por cima o cluster recebe o equivalente a cerca de 45 GPUs de trabalho. 32 GPUs não dão conta, então uma fila acumulada cresce a cada segundo que dura o esforço do lançamento. Quais jobs esperam nessa fila acumulada é decidido pela fila.

## O design de referência

Um Web client chama 2 App Servers Go, que publicam cada job em uma Queue RabbitMQ com "Ao vivo antes do volume (prioridade)" ligado e um timeout de visibilidade de 60 s. Cinco nós de GPU consomem dela, cada um um Worker Celery com 8 Instâncias (uma por GPU), "Concorrência por instância" 1 e um tempo de serviço de 2.000 ms. Isso custa cerca de US$ 3.010 por mês: US$ 2.800 pelos cinco nós de GPU, US$ 140 pelos App Servers e US$ 70 pela Queue. Em um dia normal o p95 fica em cerca de 4,2 s sem erros, e os nós ficam entre 60% e 70% ocupados.

A prioridade é a primeira metade. Cada job urgente passa à frente de cada job em massa na fila, então um job urgente espera só a próxima GPU ficar livre, nunca a pilha. Os jobs em massa ficam com as GPUs que sobrarem, e no dia de lançamento são eles que esperam: são aceitos na hora e rodam depois, que é o que "em massa" significa. "Dia de lançamento: quatro vezes os jobs urgentes" tem um p95 de cerca de 5,3 s sem erros.

A folga é a segunda metade. A prioridade não faz GPUs aparecerem: o trabalho urgente sozinho precisa caber nas GPUs que você ainda tem quando algo quebra. "Dia de lançamento, e um nó de GPU falha por 80 s" derruba o primeiro nó de GPU aos 20 segundos, no dia de lançamento. Sobram quatro nós, 32 GPUs para cerca de 25 GPUs de trabalho urgente, cerca de 80% ocupadas, e o p95 fica em cerca de 6,0 s sem erros. O timeout de visibilidade importa aqui: os jobs que rodavam no nó que falhou voltam para a fila 60 s depois e rodam de novo, então um punhado de jobs urgentes termina muito tarde. Eles são bem menos de 5% dos jobs, então não mexem no p95. Na vida real, mantenha o timeout de visibilidade maior que o seu job mais longo, ou um job lento é entregue duas vezes (o simulador só traz de volta jobs de um nó que falhou).

Não há desafio de custo para este problema. A busca encontrou um design com 80% do custo só fazendo do primeiro cartão de GPU um nó de uma única GPU, de modo que o nó derrubado pelo teste fica minúsculo. Em um cluster real qualquer nó pode falhar, então esse design não protegeria você.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo caminho com 4 nós de GPU e uma fila simples do tipo primeiro a entrar, primeiro a sair. Custa cerca de US$ 2.450 e passa em "Um dia de trabalho normal" com um p95 de cerca de 4,6 s, com os nós cerca de 80% ocupados.

No dia de lançamento o cluster recebe o equivalente a cerca de 45 GPUs de trabalho para 32 GPUs, e a fila cresce a cada segundo. Cada novo job urgente entra no fim da fila, atrás de cada job em massa que já espera, então a espera dele cresce com a pilha: o p95 de cada segundo passa de 8 s em poucos segundos e continua subindo, e o teste termina com um p95 de cerca de 49 s. Nenhum job falha; os jobs urgentes só esperam por jobs em massa pelos quais ninguém está esperando.

Quando um nó também falha, as 24 GPUs que sobram ficam ainda mais atrasadas, e o p95 passa de um minuto.

Corrigir só uma metade não basta. Com prioridade mas ainda 4 nós, o dia de lançamento passa (cerca de 5,9 s), mas quando um nó falha o trabalho urgente sozinho, cerca de 25 GPUs, não cabe mais nas 24 que sobram: p95 de cerca de 13,9 s. Com mais nós mas sem prioridade, você precisa de GPUs suficientes para todo o trabalho, urgente e em massa: 7 nós (US$ 4.130) ainda falham no teste do nó com cerca de 11,2 s, e 8 nós passam, mas custam cerca de US$ 4.690, acima do orçamento.

A lição é esta: em um cluster de GPU compartilhado, o trabalho em massa existe para preencher cada GPU livre, então o cluster roda quase cheio de propósito. Aí a ordem da fila decide quem espera, e o trabalho urgente precisa ir primeiro. Dimensione o cluster para o trabalho urgente no pico com um nó perdido, e deixe o trabalho em massa absorver o resto.

## O que o simulador deixa de fora

A escala de tempo: jobs reais rodam por minutos ou horas, e um dia de lançamento real dura mais que dois minutos. Cada nó de GPU é um cartão Worker, com o preço das instâncias de Worker do registro, não com preços reais de GPU, e o simulador não impede que você aumente a "Concorrência por instância" para mais de um job por GPU. Jobs em massa em execução nunca são preemptados (parados para liberar uma GPU para um urgente), os jobs nunca precisam de mais de uma GPU, e não há checkpoints, então um job em um nó que falhou recomeça do início. A memória da GPU, os dados que cada job carrega, a distribuição dos jobs entre os nós e as cotas justas entre times não são simulados. A chave "Ao vivo antes do volume (prioridade)" funciona em todos os flavours de Queue aqui; o RabbitMQ tem prioridades de mensagem, enquanto com o Amazon SQS você usaria duas filas.

## Coisas para experimentar

- Desligue "Ao vivo antes do volume (prioridade)" e rode o dia de lançamento. Veja o p95 de cada segundo subir.
- Remova um nó de GPU e rode o teste de falha do nó. Compare as GPUs do trabalho urgente com as GPUs que sobram.
- Defina o timeout de visibilidade em 10 s e rode o teste de falha do nó. Os jobs do nó que falhou voltam mais cedo, mas na vida real cada job mais longo que 10 s também seria entregue duas vezes; o simulador não mostra isso.
