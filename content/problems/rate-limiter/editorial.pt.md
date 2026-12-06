# Solução comentada

## Para onde vai a carga

No pico, as 50 chaves de clientes enviam juntas cerca de 2.970 requisições/s, perto de 59 cada. A chave abusiva acrescenta cerca de 30. Isso é trabalho fácil para dois App Servers e um banco de dados PostgreSQL. O perigo não é o total; é que uma única chave pode multiplicar sua taxa sem aviso. Em "Uma chave inunda a API" a chave ruim envia 300 vezes sua taxa habitual, cerca de 9.000 requisições/s extras. Tudo atrás da borda é compartilhado, então se essas chamadas entram, elas tomam as threads de que os clientes reais precisam.

## O design de referência

Um Rate Limiter (Envoy) fica na borda com um limite de 200 requisições/s por chave e uma rajada de 400. Atrás dele estão 2 App Servers Go e um banco de dados PostgreSQL. O design inteiro custa cerca de US$ 430 por mês.

Como o Rate Limiter mantém um token bucket por chave, a inundação esvazia só o bucket da chave ruim. As chamadas extras dela são descartadas na borda, o que o juiz conta como sucesso, e os App Servers nunca as veem. Os outros 50 buckets continuam cheios.

Em "O dia de lançamento de todos os clientes (×2 por 15 s)", cada cliente chega perto de 119 requisições/s no pico. Isso fica bem dentro do limite de 200, então ninguém real é recusado.

## Por que a primeira tentativa quebra

A primeira tentativa de sempre coloca um Load Balancer na frente de 2 App Servers Go e do PostgreSQL. Ela passa em um dia normal. Durante a inundação, o Load Balancer repassa toda chamada, os App Servers saturam, e cerca de 22% das requisições de todo mundo falham. Os clientes honestos pagam pelo comportamento de uma chave.

O erro oposto é um limite apertado com uma rajada pequena. Um Rate Limiter a 100 requisições/s por chave parece seguro em um dia normal, já que 59 está abaixo de 100. No dia de lançamento cada cliente precisa de cerca de 119, 19 por segundo acima do limite. A rajada é o que decide o resultado. Cada bucket guarda até o valor da rajada em tokens sobrando, e está cheio quando o pico começa. Ao longo dos 15 segundos um cliente passa cerca de 285 chamadas do limite. Com a rajada padrão de 100 o bucket seca, o limitador descarta chamadas legítimas, e cerca de 4,4% da execução falha, cada chamada descartada contando como erro. Uma rajada de 300 ainda falha, com cerca de 0,36%. Uma rajada de 400 segura o pico inteiro: 0,004% de erros, abaixo do limite de 0,1%. Isso só funciona porque o pico é curto; a 19 chamadas por segundo acima, 400 tokens duram cerca de 21 segundos. Deixe folga acima do momento mais movimentado de um cliente real, não da média dele, seja no limite ou em uma rajada que cubra o pico inteiro.

## Coisas para testar

- Reduza o limite por chave para 100 e rode o dia de lançamento. Depois reduza a rajada para 100 e rode de novo.
- Defina a rajada como 1 e rode um dia normal. As requisições não chegam espaçadas por igual, então até um limite muito acima de 59 começa a descartar chamadas reais.
- Troque o Rate Limiter por um Load Balancer e adicione App Servers até a inundação passar. Compare o custo.
