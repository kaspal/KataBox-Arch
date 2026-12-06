# Solução comentada

## Para onde vai a carga

Oito requisições por segundo é muito pouco tráfego para um gateway. O que acaba primeiro é a conta do provedor: 400.000 tokens por minuto, divididos por dez equipes. Uma requisição típica tem cerca de 400 tokens de entrada e 60 de saída, cerca de 460 tokens, então um dia normal gasta cerca de 8 × 460 × 60 ≈ 221.000 tokens por minuto, um pouco mais da metade da conta. O limite de requisições da conta, 4.000 por minuto, está mais longe: 8 × 60 = 480.

A cota de cada equipe, 55.000 tokens por minuto, é 55.000 / 60 ≈ 917 tokens por segundo, cerca de 2 requisições típicas por segundo. Em um dia normal cada equipe envia cerca de 0,8 requisição por segundo, cerca de 370 tokens por segundo.

Na inundação, uma equipe envia 40 vezes o tráfego de costume, cerca de 32 requisições por segundo. Junto com as 7,2 das outras nove equipes, são cerca de 39 × 460 × 60 ≈ 1.080.000 tokens por minuto, quase três vezes o que a conta permite. O limite do provedor é um bucket que guarda a cota de um minuto, então ele dura um tempo e depois recusa o que vier, de qualquer equipe.

## O design de referência

Um AWS ALB distribui o tráfego entre dois cartões API Gateway, LiteLLM (gateway de LLM). Os dois estão conectados a um único Rate Limiter compartilhado, Token bucket no Redis, com a Contagem em Tokens (prompt + resposta), um Limite de 917 tokens por segundo e uma Rajada de 10.000 tokens. O limitador mantém um bucket por chave de API e, como é um único cartão, uma equipe recebe os mesmos 917 tokens por segundo em qualquer gateway onde as chamadas dela caiam. Cada requisição tira do bucket os próprios tokens de prompt e de resposta, então uma equipe que envia prompts longos passa menos requisições do que uma que envia prompts curtos. A Rajada equivale a cerca de 20 requisições típicas: as chamadas de uma equipe chegam ao acaso, e as longas às vezes vêm juntas. Com uma Rajada de 3.000, algumas chamadas de uma equipe comum recebem 429 mesmo em um dia normal, o bastante para perder a meta de 99,9% de disponibilidade. Atrás do limitador, um App Server Go (2 instâncias) chama um cartão de Inferência de modelo, Claude API, preso aos 4.000 requisições e 400.000 tokens por minuto da conta.

Custa cerca de US$ 32.108 por mês. Quase tudo são tokens: US$ 31.633 para a Claude API. Os dois gateways custam US$ 140 cada, o App Server US$ 140, o limitador US$ 30 e o ALB US$ 25. A conta de tokens fica um pouco acima de 8 requisições por segundo × um mês × US$ 0,0014 por requisição típica ≈ US$ 29.000, porque as requisições longas puxam a média para cima. Um dia normal tem p95 de cerca de 2,4 s para a resposta inteira, p95 do tempo até o primeiro token de cerca de 1,3 s, e nenhum erro.

"Uma equipe roda um script que inunda o gateway" dura 120 segundos, com essa equipe a 40 vezes o próprio tráfego. O bucket dela no limitador deixa passar 917 tokens por segundo, cerca de 2 requisições típicas, e recusa o resto, o que conta como sucesso. O modelo recebe o tráfego de costume das outras nove equipes mais no máximo 55.000 tokens por minuto do script: pela estimativa acima, cerca de 199.000 + 55.000 ≈ 254.000 tokens por minuto, bem abaixo dos 400.000 da conta. Não há erros, e o p95 continua em cerca de 2,4 s.

"Um nó do gateway se perde" para o primeiro cartão de gateway aos 20 segundos, por 20 segundos. Este teste permite 5% de erros e 95% de disponibilidade. Cerca de metade das requisições falha nos dois segundos antes de o load balancer parar de mandar tráfego ao cartão morto; depois o segundo gateway carrega tudo. O teste termina com cerca de 2,7% de erros. Com um único cartão de gateway, toda requisição falha durante os 20 segundos inteiros: cerca de 38% de erros.

O desafio de custo não tem meta aqui: a busca não encontrou nada mais barato que a referência por mais do que alguns dólares, porque os tokens são 99% da conta e todo design paga pelos mesmos tokens em um dia normal.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é o mesmo ALB e dois gateways LiteLLM, conectados direto ao App Server, sem limitador. Custa cerca de US$ 32.078 e passa em "Um dia normal" igual à referência.

Na inundação, nada fica entre o script e a conta. O bucket da conta começa com a cota de um minuto cheia e, por volta dos 30 segundos, está vazio. A partir daí, mais ou menos metade das requisições de cada segundo é recusada com um 429, e as nove equipes que não fizeram nada de errado perdem as chamadas junto com as da equipe que inunda. O teste termina com cerca de 42,5% de erros. A conta também cresce: projetada para um mês, a inundação custa cerca de US$ 83.501, contra US$ 39.962 da referência no mesmo teste.

O segundo cartão de gateway faz o design ingênuo passar em "Um nó do gateway se perde": as duas falhas são lições separadas.

A lição é esta: um limite de provedor compartilhado é um recurso compartilhado, e o provedor não consegue distinguir as suas equipes. Só o seu gateway consegue. Dê a cada tenant o próprio limite ali, dimensionado pela cota de tokens dele, e confira que todo o tráfego normal mais um tenant no limite ainda cabem na conta.

## O que o simulador deixa de fora

O Rate Limiter tira do bucket os tokens de prompt e de resposta de uma requisição quando ela chega, como se soubesse de antemão o tamanho da resposta; um gateway real conta o prompt na entrada e acerta a resposta depois da chamada. No simulador um cartão de gateway não consegue chamar um modelo, então um App Server faz a chamada por ele. Os outros recursos do LiteLLM (recorrer a outro provedor ou modelo, cache, orçamentos em dólares por chave) não são simulados. O limite do provedor é um bucket que guarda a cota de um minuto, reabastecido continuamente; provedores reais contam do jeito deles. O streaming não é simulado: um App Server espera a resposta inteira, e o tempo até o primeiro token é medido dentro da chamada ao modelo. Cabeçalhos Retry-After não são simulados. Os preços são os preços didáticos do registro para a Claude API (US$ 2 por milhão de tokens de entrada e US$ 10 por milhão de tokens de saída), e os tokens de uma execução são cobrados como se o pico durasse um mês. A qualidade das respostas não é simulada de forma alguma.

## Coisas para testar

- Remova o Rate Limiter e execute a inundação. Encontre o segundo em que a conta se esgota e compare com 400.000 tokens divididos pelo déficit da inundação por minuto.
- Defina o Limite do limitador em 10.000 tokens por segundo e execute a inundação de novo. Depois tente 6.000: passa no teste de 2 minutos, mas calcule quanto tempo o minuto de tokens da conta duraria nesse ritmo.
- Defina a Contagem do limitador em Requisições, com um Limite de 2 e uma Rajada de 10. Calcule quantos tokens por minuto uma equipe consegue passar se todos os prompts dela tiverem 1.000 tokens.
- Apague o segundo cartão de gateway e execute "Um nó do gateway se perde".
