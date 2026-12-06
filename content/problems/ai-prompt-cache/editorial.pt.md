# Solução comentada

## Para onde vai a carga

Uma chamada de tradução usa cerca de 1.200 + 120 = 1.320 tokens. No pico de 25 requisições por segundo, mandar todas para o modelo dá 33.000 tokens por segundo, cerca de 1.980.000 por minuto: 66% dos 3.000.000 da conta. Também são 1.500 requisições por minuto, metade das 3.000 permitidas. Então um dia normal cabe, e cada chamada custa cerca de meio centavo (1.200 tokens de entrada a US$ 2 por milhão, 120 de saída a US$ 10 por milhão).

O teste oculto, "Uma campanha de férias coloca 50 anúncios na página inicial", dura 180 s e multiplica os anúncios em destaque por 30. Eles vão de 1,25 para 37,5 requisições por segundo, e o site inteiro de 25 para cerca de 61. Mandado ao modelo, isso dá cerca de 3.675 requisições por minuto e 4,85 milhões de tokens por minuto: bem acima dos dois limites.

Mas o tráfego da campanha é o mais repetitivo que existe. 400 prompts (50 anúncios em 8 idiomas) são pedidos cerca de 37 vezes por segundo, então cada um volta a cada 11 s em média. O prompt é montado com instruções fixas, o anúncio e o idioma, então uma repetição é o mesmo texto byte a byte, e o modelo escreveria a mesma tradução de novo. Um cache de chave exata com o prompt como chave responde todos depois do primeiro.

## O design de referência

O Web client envia as requisições para um card App Server Go (suas 2 instâncias padrão). O App Server lê um Cache Redis com 2 GB de memória e um TTL de 3.600 s, no seu Modo padrão "Chaves exatas". Em uma falha de cache ele chama um card Model Inference Claude API com os padrões, e a resposta preenche o cache. 1.000.000 de prompts a 2 KB cada dá cerca de 2 GB, então o cache consegue guardar todos os pares.

O TTL é a única prop alterada, e o enunciado o define: a edição de um anfitrião precisa chegar aos hóspedes em até uma hora, então uma tradução pode ficar em cache por 3.600 s. Com os 300 s padrão o design ainda passa, mas custa cerca de US$ 237.698 por mês em vez de US$ 186.760: uma resposta guardada por uma hora é pedida de novo muitas mais vezes antes de expirar, então menos chamadas chegam ao modelo.

Custa cerca de US$ 186.760 por mês: cerca de US$ 186.596 pelos tokens do modelo, US$ 140 pelos App Servers e US$ 24 pelo Redis. Em um dia normal o cache responde cerca de um quarto das traduções do dia a dia e quase todas as em destaque; o resto da cauda longa, um milhão de pares com uma curva Zipf suave, é espalhado demais para se repetir dentro de uma hora. O p95 é de cerca de 3.471 ms, definido pelas chamadas que vão ao modelo, sem erros.

Na campanha as traduções em destaque vêm quase todas do cache: a conta do modelo quase não muda (cerca de US$ 188.706 por mês com esse tráfego), cerca de 19 chamadas por segundo, mais ou menos metade do limite de tokens. O p95 cai para cerca de 3.082 ms, porque mais respostas vêm do cache, e os erros ficam em cerca de 0,02% (as respostas mais longas, que passam dos 5 s do cliente).

O desafio de custo não encontrou nenhum design mais barato que passe (sem desafio): o melhor que encontrou depois de 30 avaliações custou 100% da referência. Os tokens são quase toda a conta, e quais prompts se repetem é definido pelo tráfego, não pelo design.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum manda toda requisição direto para o modelo, sem cache. Como toda requisição agora segura seu slot de App Server durante toda a chamada ao modelo, ela costuma receber 4 App Servers em vez de 2. Custa cerca de US$ 251.609 por mês, abaixo do orçamento, e passa em "Um dia normal" com um p95 de cerca de 3.611 ms e sem erros.

Na campanha toda visualização em destaque vira uma chamada ao modelo: cerca de 61 chamadas por segundo, acima dos dois limites por minuto. O token bucket guarda a cota de um minuto, então o primeiro minuto e meio ainda passa com o que foi poupado; quando ele esvazia, cerca de um terço das chamadas recebe um 429. O teste termina com cerca de 20,8% de erros, contra um limite de 2%. Com os 2 App Servers padrão é pior (cerca de 57% de erros): toda chamada espera cerca de 2,5 s pelo modelo, então os 128 slots dos App Servers também enchem.

A questão é esta: quando os prompts se repetem palavra por palavra, as respostas do modelo também se repetem. Guarde-as em um cache exato, com o prompt como chave, e um pico de requisições idênticas custa uma chamada por prompt em vez de uma por hóspede, tanto na conta quanto contra os limites da conta.

## O que o simulador deixa de fora

O simulador modela taxas de acerto, limites de tokens e custo de tokens, não as traduções em si. Um modelo pode redigir a mesma tradução de outro jeito em uma segunda chamada; guardar a primeira resposta faz os hóspedes verem um texto único e consistente, que costuma ser o que você quer. As edições não são simuladas: o TTL representa o quanto uma tradução pode ficar desatualizada, e uma edição não remove a cópia antiga. O cache de prompts dos próprios provedores, que cobra um prefixo de prompt repetido a um preço menor, não é modelado; aqui uma resposta em cache pula o modelo inteiramente. A latência é contada até o último token; streaming não é simulado. Os preços são os preços didáticos do registro para um modelo hospedado da classe Sonnet. O card aceita qualquer limite de taxa que você digitar, e é por isso que o problema os fixa.

## Coisas para testar

- Volte o TTL da referência para 300 s e compare o custo mensal.
- Remova o cache da referência e rode o teste oculto com 2 e depois 4 App Servers. Quais erros são 429, e quais são App Servers cheios?
- Multiplique 61 requisições por segundo por 1.320 tokens e 60 s, e compare com os 3.000.000 de tokens por minuto.
