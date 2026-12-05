# Solução comentada

## Para onde vai a carga

Comece pelo modelo de chat, porque ele é a única parte com um limite rígido e quase toda a conta. Uma pergunta usa em média cerca de 1.850 tokens (as medianas são 1.500 de entrada e 250 de saída; os prompts e as respostas longas puxam a média para cima). A 200 perguntas por segundo, mandar toda pergunta ao modelo dá 12.000 requisições por minuto, 75% do limite de 16.000, e cerca de 22 milhões de tokens por minuto, 74% do limite de 30 milhões. Cabe em um dia normal, com um quarto de folga. Cada pergunta custa cerca de US$ 0,0059 (1.574 tokens de entrada a US$ 2 por milhão, 273 de saída a US$ 10 por milhão), então 200 por segundo dão cerca de US$ 3,1 milhões por mês.

Os baldes por minuto começam cheios com a cota de um minuto, então uma rajada curta passa; o que os quebra é uma demanda acima do limite por mais de um minuto. Os testes ocultos fazem exatamente isso. "Estoura uma notícia: todo mundo faz as mesmas poucas perguntas" triplica o tráfego de 10 s até o fim de um teste de 180 s e deixa as perguntas muito mais quentes (uma popularidade Zipf de 1,2 em vez de 0,95). "O pico da noite dura quatro minutos" dobra o tráfego por 240 s, com a popularidade de sempre.

Então a pergunta real é quantas perguntas o modelo precisa responder. Perguntas populares chegam palavra por palavra, e uma resposta pode ser reutilizada por 10 minutos. Um cache com a pergunta exata como chave responde toda pergunta que já foi feita nos últimos 10 minutos, e faz isso antes da busca, do embedding e do modelo. Quanto mais quentes as perguntas, mais ele responde. Um cache que compara por significado só consegue responder as quase repetições, que o tráfego fixa em um quarto, por mais quente que o assunto fique.

## O design de referência

O Web client (Timeout 20.000 ms) envia as perguntas a um AWS ALB e a 8 instâncias de App Server Go com uma Concorrência por instância de 512. Um App Server segura seu slot durante a resposta inteira, cerca de 5 s, então 200 perguntas por segundo mantêm no máximo cerca de 1.000 slots ocupados: ele precisa de muitos slots, não de muita CPU. O App Server lê primeiro um Cache Redis, Modo "Chaves exatas", seus 2 GB padrão, com um TTL de 600 s, o máximo que a regra de atualidade permite. Em 10 minutos chegam no máximo 120.000 perguntas (360.000 na tempestade), e 2 GB guardam cerca de 520.000 respostas de 4 KB, então a memória não é o limite: o TTL é.

Em uma falha de cache, o App Server consulta um Search Index Elasticsearch com os valores padrão (2 shards, 1 réplica), gera o embedding da pergunta no NVIDIA Triton (2 instâncias, Tipo de modelo "Embeddings", Velocidade do prompt 50.000 tokens/s), busca em um Vector Database Qdrant com 2 shards de 50 milhões de trechos cada (Vetores (milhões) 100) e chama um card Model Inference Claude API nos limites da conta. O simulador dá à etapa de embedding o mesmo prompt de 1.500 tokens do modelo de chat, então, com os 5.000 tokens/s padrão do Triton, cada embedding levaria 300 ms e a camada de embedding, não o limite do modelo, seria a primeira coisa a encher; 50.000 tokens/s a mantêm em cerca de 35 ms.

Ele custa cerca de US$ 1.783.615 por mês: US$ 1.780.768 pelos tokens do modelo, US$ 1.468 pelo Triton, US$ 560 pelos App Servers, US$ 520 pelo Qdrant, US$ 250 pelo Elasticsearch, US$ 24 pelo Redis e US$ 25 pelo ALB. O orçamento de US$ 3,3 milhões é cerca de 1,9 vez isso. Em um dia normal o cache responde cerca de 42% das perguntas, então cerca de 115 por segundo chegam ao modelo: cerca de 6.900 requisições e 12,8 milhões de tokens por minuto, 43% de cada limite. O p95 fica em cerca de 5.924 ms, definido pelas perguntas que vão ao modelo, sem erros. As camadas de recuperação ficam com pouca carga (Search Index 11%, Vector Database 9%, Triton 3%, App Servers 11%).

Na tempestade, o cache responde cerca de 86% das perguntas: menos de 90 por segundo chegam ao modelo enquanto chegam 600, cerca de 31% do limite de requisições. O p95 cai para cerca de 4.490 ms, porque mais respostas vêm do cache, e não há erros. No pico longo, mais perguntas se repetem dentro dos 10 minutos, então o cache responde cerca de 44%: cerca de 224 por segundo chegam ao modelo, cerca de 13.400 requisições e 24,8 milhões de tokens por minuto, 84% dos limites. O p95 fica em cerca de 5.924 ms, sem erros.

Uma CDN CloudFront com um TTL de 600 s na frente do ALB, em vez do Cache Redis, funciona igualmente bem: as respostas são as mesmas para todos, então a borda pode guardá-las. Ela passa em todos os testes por cerca de US$ 1.779.174.

O desafio de custo não encontrou um design mais barato que passe (nenhum desafio, após 60 avaliações): os tokens do modelo são mais de 99% da conta, e a parcela de perguntas que um cache pode responder é definida pelo tráfego e pela regra dos 10 minutos.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo pipeline sem cache: toda pergunta vai para a busca, o embedding, a busca vetorial e o modelo. Ela passa em "Um dia normal" com um p95 de cerca de 6.413 ms, a 75% do limite de requisições. Custa cerca de US$ 3.099.680 por mês, 1,74 vez a referência e 94% do orçamento: o teto de custo está quase gasto antes de qualquer coisa dar errado.

Quando a notícia estoura, 600 perguntas por segundo viram 36.000 requisições por minuto, 2,25 vezes o limite. A cota de um minuto do balde acaba cerca de 48 s depois do início da tempestade; a partir de cerca de 57 s, em torno de 55% das chamadas recebem um 429, e o teste termina com cerca de 39% de erros. O resto do pipeline está bem: mesmo com três vezes o tráfego, o Search Index e o Vector Database ficam só cerca de metade ocupados. Só o limite do modelo quebra.

No pico longo, 400 perguntas por segundo são 24.000 requisições por minuto, 1,5 vez o limite. O balde dura cerca de dois minutos; a partir de cerca de 120 s, cerca de um terço das chamadas recebe um 429, e o teste termina com cerca de 17% de erros. Nesse ritmo, a conta de tokens seria de cerca de US$ 5,2 milhões por mês.

Um cache que compara por significado não a salva. Um Redis em Modo "Semântico (quase repetições)" gasta 15 ms por consulta em uma única thread, então 200 consultas por segundo são 3 s de trabalho por segundo: ele satura e descarta cerca de dois terços das perguntas em um dia normal. Um Dragonfly multithread com 128 GB em modo semântico passa no dia normal e no pico longo, mas nunca consegue responder mais do que o quarto das perguntas que são quase repetições, então na tempestade cerca de 450 perguntas por segundo ainda chegam ao modelo, e ele termina com cerca de 59% de erros.

A questão é esta: na frente de um modelo hospedado com limites por minuto, as perguntas que você não envia são a sua capacidade. O tráfego em alta se repete palavra por palavra, então um cache exato de respostas na frente de todo o pipeline cresce com a tendência, mantém o modelo abaixo dos limites e corta a conta de tokens quase pela metade.

## O que o simulador deixa de fora

O simulador modela limites de requisições e de tokens, latência, taxas de acerto de cache e custo de tokens, não a qualidade das respostas. Ele não verifica se uma resposta em cache ainda está certa: a regra de atualidade de 10 minutos é do enunciado, e o card aceita qualquer TTL que você digitar, e é por isso que o enunciado o fixa (um TTL mais longo responderia mais e erraria mais vezes sobre as notícias). Os acertos de um cache exato vêm da posição de popularidade de cada pergunta e do TTL; normalizar as perguntas (maiúsculas, espaços) não é modelado. Um provedor cortando seus limites no meio de um incidente também não é simulado: um teste não pode mudar os limites de um card Model Inference, então os testes ocultos aumentam a demanda contra um limite fixo. O card aceita qualquer limite de taxa que você digitar, e é por isso que o enunciado os fixa. A etapa de embedding é cobrada com os tokens do prompt inteiro, como dito acima, e o Triton auto-hospedado é cobrado por instância, não por token. A latência é contada até o último token; streaming não é simulado. Rastrear e atualizar o índice não são simulados, e os tempos de busca e de busca vetorial vêm das fórmulas do simulador, não de benchmarks. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet.

## Coisas para tentar

- Mude o Modo do Cache Redis para "Semântico (quase repetições)" e execute "Um dia normal". Observe a utilização do cache; depois tente um Dragonfly com 128 GB em modo semântico e calcule quantas perguntas chegam ao modelo em uma tempestade com um quarto de quase repetições.
- Volte o TTL ao padrão de 300 s. O custo sobe para cerca de US$ 1,93 milhão; compare as requisições por minuto do pico longo com o limite.
- Substitua o Cache Redis por uma CDN CloudFront (TTL 600 s) na frente do ALB e compare o custo.
