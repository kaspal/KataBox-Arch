# Solução comentada

## Para onde vai a carga

20 mensagens por segundo são 1.200 por minuto. Uma mensagem leva cerca de 600 tokens de prompt e 60 tokens de resposta, então no pico o assistente usa cerca de 1.200 × 660 ≈ 792.000 tokens por minuto. Um App Server conectado a dois modelos de chat envia as chamadas a eles alternadamente, então em um dia normal cada provedor recebe cerca de 600 requisições e 396.000 tokens por minuto, bem dentro das duas contas.

Uma resposta leva segundos, não milissegundos. Na Claude API o primeiro token chega depois de cerca de 1.100 ms mais 600 tokens de prompt a 5.000 por segundo, cerca de 1,22 s no total, e os 60 tokens de resposta levam mais 60 / 100 por segundo = 0,6 s. A OpenAI API começa antes e escreve mais devagar: cerca de 890 ms + 0,12 s ≈ 1,01 s até o primeiro token, depois 60 / 65 por segundo ≈ 0,92 s. Uma resposta longa de 150 tokens depois de um prompt de 1.500 tokens leva cerca de 2,9 s na Claude API e 3,5 s na OpenAI API, e as raras muito longas na OpenAI API passam de 5 s.

Quando um provedor falha, o outro precisa carregar tudo: 1.200 requisições e cerca de 792.000 tokens por minuto. A conta da OpenAI permite 1.500 e 1.000.000, então ela consegue, com cerca de 20% de folga. Essa é a primeira coisa a verificar em qualquer plano de failover: o backup precisa caber a carga inteira dentro dos próprios limites, não só a sua metade habitual.

Os dois testes ocultos fazem um provedor falhar de duas formas diferentes. "Fora do ar" significa que o cartão para de responder: as chamadas a ele falham rápido, e os health checks percebem em cerca de 4 s. "Trava" significa que o cartão aceita toda chamada e responde 60 s depois: nada falha, os health checks veem um cartão vivo, e toda mensagem enviada para lá simplesmente espera.

## O design de referência

O cliente Web tem Timeout de 30.000 ms. Um AWS ALB envia as mensagens a 2 App Servers Go com Timeout da chamada de 5.000 ms, Circuit breaker com erros em 20% e Breaker aberto por 60 s. Os App Servers ficam em uma Zona de disponibilidade com um Service mesh Linkerd e Novas tentativas da mesh 3, e estão conectados a um cartão Claude API (4.000 requisições e 2.000.000 de tokens por minuto) e a um cartão OpenAI API (1.500 requisições e 1.000.000 de tokens por minuto). Isso custa cerca de US$ 107.023 por mês, e quase tudo são tokens: US$ 52.438 para a Claude API, US$ 54.420 para a OpenAI API, US$ 140 para os App Servers e US$ 25 para o ALB. A conta de tokens usa os preços de tabela do registro por milhão de tokens, como se o pico durasse o mês todo. Um dia normal tem p95 de cerca de 3.082 ms para a resposta inteira, p95 do tempo até o primeiro token de cerca de 1,4 s, e nenhum erro.

Cada configuração faz um trabalho:

- **O timeout da chamada** interrompe a espera. 5 s ficam acima de quase toda resposta normal: em um dia normal ele corta cerca de 0,35% delas (respostas muito longas na OpenAI API), e a nova tentativa as responde de novo. Um timeout mais curto corta mais respostas longas e saudáveis, e cada resposta cortada é paga duas vezes: com 3.000 ms o dia normal custa cerca de US$ 116.315, e as mensagens que esperaram 3 s antes da nova tentativa levam o p95 do tempo até o primeiro token para mais de 4 s, muito acima do limite.
- **O circuit breaker** para de pagar o timeout em toda chamada. Quando pelo menos 20 chamadas a um provedor nos últimos 10 s falharam a uma taxa de 20% ou mais, o App Server faz as chamadas a esse provedor falharem na hora por 60 s. Com Breaker aberto por 10 s, o breaker fecha enquanto o provedor ainda está travado, as próximas chamadas voltam a esperar 5 s cada, e o p95 da resposta inteira passa do limite (cerca de 7.080 ms).
- **A nova tentativa** transforma uma chamada que falhou em uma resposta. Uma nova tentativa vai para o próximo provedor da vez. Depois de um breaker aberto, é sempre o outro provedor; depois de um timeout pode ser de novo o mesmo travado, e é por isso que a referência permite 3 novas tentativas. Com 2, cerca de 0,4% das mensagens esgotam as tentativas durante o travamento: ainda passa, mas com pouca margem.

"Um provedor de modelo fica fora do ar por 60 s" derruba o primeiro cartão de modelo de chat (na ordem de id dos cartões) aos 20 segundos, por 60 segundos, em uma execução de 100 segundos. As chamadas a ele falham rápido, a mesh as tenta de novo no outro provedor, e depois de cerca de 4 s os health checks tiram o cartão morto da vez. Não há erros, e o p95 fica em cerca de 3.336 ms.

"Um provedor de modelo trava por 60 s" acrescenta 60 s a toda chamada naquele cartão durante o mesmo minuto. Nos primeiros segundos, as mensagens enviadas para lá esperam o timeout, e depois a nova tentativa as envia ao outro provedor. Depois de alguns segundos de timeouts o breaker abre, e a partir daí as chamadas que caem no provedor travado falham na hora e são tentadas de novo no outro sem esperar. Não há erros, e o p95 da resposta inteira fica em cerca de 3.757 ms. O p95 do tempo até o primeiro token fica em cerca de 1,4 s, bem abaixo do limite deste teste de 8 s: as mensagens que primeiro esperaram um timeout são menos de 1 em cada 20.

Para o desafio de custo, a busca de provas não encontrou nenhum design abaixo de 80% do custo da referência, então este problema não tem desafio. A conta é de tokens, e todo design paga pelos mesmos tokens.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é a mesma borda e os mesmos App Servers só com o cartão Claude API, e sem timeout de chamada. Custa cerca de US$ 106.135, um pouco menos que a referência: os dois provedores cobram o mesmo preço de tabela por token, e a referência ainda paga de novo pelas poucas respostas longas que seu timeout corta e tenta de novo. Passa em "Um dia normal" com p95 de cerca de 2.791 ms.

Quando o provedor está fora do ar, não há para onde ir: cerca de 62,1% das mensagens falham, todas naquele minuto.

Quando o provedor trava, é pior. As mensagens esperam até o cliente Web desistir aos 30 s, então os primeiros erros chegam 30 s depois de o travamento começar, e as mensagens que passam depois que ele termina ficaram presas por muito tempo: cerca de 35,0% de erros, e p95 de cerca de 25.145 ms.

Adicionar o segundo provedor não basta sozinho. Com os dois cartões e sem timeout, breaker nem nova tentativa, "fora do ar" faz falhar cerca de 2,0% das mensagens (os 4 s antes de os health checks perceberem), e "trava" faz falhar cerca de 19,8%: metade das chamadas vai para um provedor que parece saudável e nunca responde. Cada peça que falta também aparece:

- Um timeout e novas tentativas sem o breaker: cerca de 2,3% de erros e p95 de cerca de 12.573 ms durante o travamento. Toda chamada ao provedor travado espera 5 s antes de seguir em frente, e o simulador cobra as chamadas que ficaram penduradas: o custo desse teste sobe para cerca de US$ 153.540.
- Um timeout e o breaker sem novas tentativas: cerca de 34,9% de erros. O breaker falha rápido, mas uma falha rápida ainda é uma falha.

A lição é esta: um provedor de backup só é útil se o tráfego realmente chegar a ele em segundos. Um provedor que trava parece saudável, então você precisa de um timeout para perceber, de um breaker para parar de pagar esse timeout em toda chamada, e de uma nova tentativa para enviar a mensagem ao backup. E o backup precisa caber a carga inteira dentro dos próprios limites.

## O que o simulador deixa de fora

A qualidade das respostas não é simulada: os modelos dos dois provedores dão respostas diferentes, e nada aqui mede isso, nem o trabalho de manter um prompt funcionando bem nos dois. O timeout da chamada cobre a resposta inteira, enquanto clientes de streaming reais costumam ter também um timeout próprio para o primeiro token. O failover real costuma preferir o provedor principal e usar o backup só quando ele falha; aqui um App Server envia as chamadas aos dois alternadamente, então o backup atende metade do tráfego todo dia. O circuit breaker não tem sondagens half-open. O simulador cobra uma chamada que começa mesmo que ninguém espere a resposta; o que um provedor real cobra por uma chamada abandonada não é modelado. Páginas de status de provedores e cabeçalhos Retry-After não são simulados. Os preços são os preços de tabela do registro por milhão de tokens.

## Coisas para testar

- Defina Novas tentativas da mesh em 2, depois em 0, e execute o travamento. Conte as mensagens que esgotam as tentativas.
- Defina Breaker aberto por em 10 s e observe o p95 durante o travamento.
