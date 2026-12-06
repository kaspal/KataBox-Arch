# Solução comentada

## Para onde vai a carga

Uma tarefa de agente é uma cadeia de chamadas, e o Worker espera por cada uma enquanto segura seu slot. Uma chamada ao modelo com os tamanhos medianos leva cerca de 2,4 s: 1.100 ms antes do primeiro token, cerca de 0,3 s para ler 1.500 tokens a 5.000 por segundo e cerca de 1 s para escrever 100 tokens a 100 por segundo. Uma chamada longa (3.000 tokens de entrada, 250 de saída) leva cerca de 4,2 s. As ferramentas são rápidas em comparação: de dezenas a centenas de milissegundos.

Então uma pergunta (duas chamadas ao modelo) leva cerca de 5,2 s, e um reembolso (quatro) cerca de 10,2 s. A 2 tarefas por segundo, com 80% de perguntas, um card Worker mantém cerca de 2 × (0,8 × 5,2 + 0,2 × 10,2) ≈ 12 slots ocupados ao mesmo tempo. Um Worker Celery tem 8 slots por instância.

Os limites do modelo não são o problema aqui. 2,4 chamadas ao modelo por tarefa dão cerca de 290 chamadas por minuto contra 4.000, e cerca de 460.000 tokens por minuto nos tamanhos medianos (as chamadas longas puxam a média real cerca de um quarto para cima) contra 2.000.000.

O que quebra um design é o tempo. Quando o rastreamento leva 40 s por chamada, uma tarefa que espera por ele segura seu slot 40 s a mais: cerca de 2 × 46 ≈ 92 slots ocupados ao mesmo tempo. E na semana de devoluções a mistura muda: 1,6 pergunta e 2 reembolsos por segundo precisam de cerca de 1,6 × 5,2 + 2 × 10,2 ≈ 29 slots.

## O design de referência

Um cliente Web envia as tarefas a um App Server Go, que as publica em uma Queue Amazon SQS com Máximo de novas tentativas em 6. Um Worker Celery com 5 Instâncias (40 slots) e o Timeout da chamada em 8.000 ms as consome e chama um card Model Inference Claude API com o Limite de tokens por minuto em 2.000.000. Ele custa cerca de US$ 63.282 por mês, e os tokens são quase tudo: cerca de US$ 62.784 na Claude API, US$ 350 para o Worker, US$ 140 para o App Server e US$ 7 para a Queue. Em um dia normal o p95 até a conclusão é de cerca de 12,1 s, sem erros, e o Worker fica cerca de 38% ocupado.

O Timeout da chamada é um único número para todas as chamadas que o Worker faz, então ele precisa comportar a chamada mais lenta sem a qual a tarefa não consegue seguir: uma chamada longa ao modelo, cerca de 4,2 s. 8 s deixam espaço para isso e ainda limitam uma ferramenta lenta. De vez em quando uma chamada longa ao modelo passa do limite; as 6 novas tentativas da Queue dão outra chance a essa tarefa em vez de perdê-la.

"A API de rastreamento da transportadora demora 40 s por chamada" acrescenta 40 s a cada chamada de rastreamento a partir dos 20 segundos, por 60 segundos, em uma execução de 2 minutos. O Worker para de esperar pelo rastreamento depois de 8 s, e como o rastreamento é opcional, o agente continua e responde a partir do registro do pedido. A chamada de rastreamento que ele abandonou continua rodando, sem ninguém esperar por ela, mas não segura mais um slot. Uma tarefa agora leva cerca de 8 s a mais, então a maioria dos 40 slots fica ocupada durante a lentidão. O p95 é de cerca de 17,6 s, sem erros, e o Worker fica cerca de 45% ocupado ao longo da execução.

"Semana de devoluções: cinco vezes os reembolsos" multiplica os reembolsos por 5 durante os 2 minutos da execução. Cerca de 29 slots ficam ocupados nos tamanhos medianos, e os 40 slots têm espaço também para as tarefas longas: o Worker fica cerca de 74% ocupado, o p95 é de cerca de 15,6 s e não há erros. A conta de tokens para essa mistura é cerca do dobro da de um dia normal, e os 2.000.000 tokens por minuto da conta ainda a cobrem.

Não há desafio de custo para este problema. Os tokens são mais de 99% da conta e o tráfego os define, então o design mais barato encontrado que passa em todos os testes custa o mesmo que o de referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma cadeia com um Worker Celery de 3 Instâncias (24 slots) e sem Timeout da chamada. Ela custa cerca de US$ 63.142 e passa em "Um dia normal" com o mesmo p95 de cerca de 12,1 s; seu Worker fica cerca de 63% ocupado.

Quando o rastreamento fica lento, ela falha com um p95 de mais de um minuto. Toda tarefa espera os 40 s inteiros pelo rastreamento, então cada uma segura seu slot cerca de 46 s em vez de 6. Os 24 slots enchem em segundos, as novas tarefas esperam na Queue atrás deles, e a espera cresce enquanto durar a lentidão. A partir de cerca de 64 segundos, as tarefas que terminam a cada segundo têm um p95 entre 36 s e mais de um minuto. O Worker fica cerca de 86% ocupado. Nada falha: o rastreamento ainda responde, só que tarde demais para ser útil, e é por isso que o agente deveria parar de perguntar.

A semana de devoluções também falha, com um p95 de cerca de 38,1 s: chega trabalho para cerca de 29 slots e há 24 slots, então a Queue cresce e o Worker fica cerca de 96% ocupado.

Corrigir só metade não basta:

- A primeira tentativa com o Timeout da chamada em 10.000 ms passa na lentidão (um p95 de cerca de 22,8 s) e ainda falha na semana de devoluções com cerca de 38,1 s: um timeout limita uma tarefa, mas não acrescenta slots.
- 5 Instâncias sem Timeout da chamada passam na semana de devoluções e falham na lentidão com um p95 de cerca de 62,5 s. 8 Instâncias ainda falham, com cerca de 52,3 s: cerca de 92 slots de espera é mais do que qualquer pool razoável.

A questão é esta: toda chamada que um agente faz precisa de um limite de tempo, e os passos sem os quais a tarefa consegue seguir devem poder falhar. Assim uma ferramenta lenta custa a cada tarefa no máximo o seu timeout, em vez de segurar todas as tarefas e todos os slots. E dimensione os workers para as cadeias mais longas que você espera, com folga, porque cada passo de um agente segura o slot.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada: uma resposta escrita sem o resultado do rastreamento conta o mesmo que uma com ele. Um agente real decide seus passos à medida que avança, então o número de chamadas ao modelo e às ferramentas varia de tarefa para tarefa; aqui cada tipo de tarefa tem uma cadeia fixa. O Timeout da chamada é um único valor para todas as chamadas de um Worker; código real costuma definir um timeout por ferramenta e um orçamento de tempo ou de passos para a tarefa inteira. Chamadas a ferramentas feitas em paralelo, novas tentativas de uma única chamada a uma ferramenta e um teto para as iterações do agente não são simulados. As ferramentas não têm preço aqui, e as chamadas de rastreamento que o Worker abandonou não custam nada. A lentidão dura 60 s em uma execução de 2 minutos; uma real pode durar muito mais, e então a fila acumulada da primeira tentativa nunca esvazia. Os preços dos tokens são os valores didáticos do registro.

## Coisas para testar

- Remova o Timeout da chamada do design de referência e rode a lentidão. Veja os slots do Worker encherem.
- Coloque o Worker com 3 Instâncias no design de referência e rode a semana de devoluções. Quantos slots a nova mistura precisa?
- Baixe o Limite de tokens por minuto para 400.000 e rode a semana de devoluções. Qual limite acaba primeiro agora?
