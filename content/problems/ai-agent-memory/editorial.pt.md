# Solução comentada

## Para onde vai a carga

Os três tipos de memória são lidos de três jeitos diferentes. As memórias de longo prazo são encontradas pelo significado: o agente não sabe de qual fato precisa, então pede as 20 memórias mais próximas da consulta, uma busca vetorial. O episódio é encontrado pelo seu id: o agente conhece a sessão, então é uma consulta por chave em um NoSQL store, barata e rápida. Um turno salvo é uma escrita por chave no mesmo armazenamento, e no cache para que o próximo carregamento o veja.

A busca vetorial é a parte cara. No pico, 350 recuperações por segundo levam cerca de 30 ms cada (um pouco mais em média), então um shard de 16 buscas ao mesmo tempo fica cerca de 80% ocupado. Isso passa em um dia normal, com pouca folga.

Fazer sharding muda menos do que parece. O tempo de uma busca cresce com o logaritmo dos vetores por shard, e um pouco com os shards cujas respostas ela mescla: cerca de 30 ms em um shard, cerca de 29,5 ms em quatro. Dividir as memórias não deixa uma busca mais rápida. Faz mais delas rodarem ao mesmo tempo: 16 por shard.

O teste oculto, "Às 9:00, as rotinas agendadas planejam para todos os usuários", dobra as recuperações durante toda a execução de 90 s (cada rotina executa etapas de planejamento, e cada etapa recupera memórias) e dobra todo o tráfego de 20 s a 60 s. No auge, 1.400 recuperações por segundo pedem cerca de 50 buscas rodando ao mesmo tempo.

## O design de referência

Um AWS ALB na frente de 2 App Servers Go. A recuperação vai para um Vector Database Qdrant com "Vetores (milhões)" definido como 800 (a contagem do enunciado) e 4 shards: 64 buscas ao mesmo tempo. Os episódios ficam em um NoSQL Store DynamoDB com os valores padrão, atrás de um Cache Redis com os valores padrão (2 GB); salvar um turno grava no DynamoDB e depois no cache, então um episódio em cache nunca é mais antigo que o seu último turno.

Custa cerca de US$ 1.722 por mês: US$ 1.040 dos 4 shards Qdrant (US$ 260 cada), cerca de US$ 494 do DynamoDB (principalmente as escritas), US$ 140 dos App Servers, US$ 25 do ALB e US$ 24 do Redis. Um dia normal tem um p95 de cerca de 67,5 ms sem erros; os shards ficam cerca de 20% ocupados.

Às 9:00, os shards ficam cerca de 56% ocupados ao longo da execução, e cerca de três quartos ocupados no auge do pico. O p95 sobe para cerca de 77,5 ms, sem erros.

Por que 4 shards: 3 shards (US$ 1.462) têm 48 buscas ao mesmo tempo para cerca de 50 no auge do pico, e a fila aparece: cerca de 2,2% de erros e um p95 de cerca de 508 ms. 8 shards (US$ 2.762) ficam acima do orçamento, e o p95 deles é de cerca de 65 ms: quase nada mais rápido, como diz a fórmula.

O cache é uma pequena economia, não a lição. Sem ele, o DynamoDB atende todo carregamento de episódio, e o design custa cerca de US$ 1.751 em vez de US$ 1.722, com o mesmo p95. Ele é mantido atualizado pela escrita a cada turno salvo; um cache preenchido só nas falhas de cache entregaria ao agente um episódio sem o seu último turno.

Para o desafio de custo não há meta: a melhor prova da busca custou 99% da referência. Os shards são a maior parte da conta, e três não bastam.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com um único shard Qdrant. Custa cerca de US$ 942 por mês e passa em "Um dia normal" com um p95 de cerca de 71,6 ms: o shard fica cerca de 80% ocupado, e a fila ainda é curta.

Às 9:00, o shard recebe cerca de 1.400 buscas por segundo e consegue concluir cerca de 450. As buscas ficam na fila, e os App Servers esperam por elas: toda recuperação ocupa um slot de App Server enquanto espera, então os slots se enchem, e os carregamentos de episódio e os salvamentos que nunca tocam o banco de dados vetorial falham junto. O teste termina com cerca de 55% de erros e um p95 de cerca de 1.541 ms.

A lição é esta: uma busca vetorial custa muito mais que uma consulta por chave, e o seu tempo quase não depende de como você divide os dados. O que o sharding compra são buscas em paralelo. Dimensione os shards para o momento de maior recuperação, e mantenha as consultas por id fora do banco de dados vetorial.

## O que o simulador deixa de fora

A qualidade da recuperação não é simulada: o simulador não sabe se as 20 memórias encontradas são as certas, nem quantos shards um índice real precisa para uma boa recuperação. As memórias de um usuário ficam todas em um shard; um mecanismo real poderia buscar em todos os shards e mesclar. Gravar novas memórias de longo prazo (gerar os embeddings e adicioná-las ao índice) não faz parte deste problema. A fórmula do tempo de busca é uma escolha de modelagem, como diz o enunciado. O DynamoDB sob demanda não tem limite de capacidade aqui além das suas partições, e o custo por milhão de escritas é o preço didático do registro.

## O que experimentar

- Defina a referência com 1, 2, 3 e 4 shards e execute o teste oculto a cada vez. Onde a fila começa?
- Defina-a com 8 shards e compare o p95 de um dia normal com o de 4. Depois compare o custo.
- Remova o Cache Redis e compare o custo do DynamoDB.
