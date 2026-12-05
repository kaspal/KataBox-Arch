# Solução comentada

## Para onde vai a carga

Em uma noite normal, chegam 2.910 downloads de pedaços e 90 verificações de atualização por segundo. As verificações de atualização são fáceis: um App Server Go e o PostgreSQL mal as notam.

Os pedaços são o problema, e não pela quantidade. Cada um tem 8 MB, então uma noite normal já envia cerca de 23 GB por segundo, e o dia de patch ("Dia de patch" roda os downloads de pedaços a 20 vezes o ritmo normal, 58.200 por segundo, e as verificações de atualização a 4 vezes) envia quase 4 Tbps. Nenhuma origem envia isso. O design só funciona se a borda enviar quase todos os pedaços e o armazenamento de objetos enviar cada pedaço à borda raramente.

O armazenamento de objetos tem o seu próprio limite neste modelo: um cartão S3 atende cerca de 1.000 leituras ao mesmo tempo, cada uma de cerca de 50 ms na mediana. No teste do dia de patch ele fica 99% ocupado com cerca de 16.700 leituras por segundo. Então o número que decide o design é quantas requisições de pedaços têm falha de cache na CDN.

## O design de referência

Os launchers falam só com uma CDN (CloudFront) cujo TTL é de uma semana (604.800 s, o máximo que o cartão permite). Os pedaços vêm do S3 atrás dela. As verificações de atualização não podem ser guardadas em cache, então a CDN as repassa a um AWS ALB, à Update API (Go, com as suas 2 instâncias padrão) e ao PostgreSQL, que guarda os manifestos.

Custa cerca de US$ 9.133 por mês: a CDN US$ 8.549 (cada requisição que passa por ela custa US$ 1,00 por milhão neste modelo, incluindo as verificações de atualização, e ela também cobra US$ 0,085 por GB das respostas que envia), o PostgreSQL US$ 260, a Update API US$ 140, o S3 US$ 159 e o ALB US$ 25. "Uma noite normal" passa sem erros e com um p95 de cerca de 27,1 ms. Cerca de 5% das requisições de pedaços ainda têm falha de cache, cerca de 150 leituras por segundo, e o S3 fica cerca de 1% ocupado: são os pedaços de builds antigos que quase ninguém baixa, que nunca foram pedidos à CDN.

"Dia de patch" roda 120 segundos com 20 vezes os downloads. Passa sem erros e com um p95 de cerca de 25,6 ms. O S3 fica cerca de 19% ocupado: as falhas de cache crescem com o tráfego, mas ficam perto de 5% dele.

Por que uma semana: um pedaço tem como nome um hash dos seus bytes, então ele nunca pode mudar sob o seu nome. Uma cópia em cache nunca está errada, por mais antiga que seja. Uma correção não precisa que a CDN esqueça nada: o manifesto do novo build cita pedaços novos, e os manifestos vêm da Update API, que a CDN não guarda em cache. Um TTL longo permite que um pedaço pedido uma vez por hora ainda esteja na borda na próxima vez. Nestes testes curtos, o TTL padrão de uma hora dá o mesmo resultado; os curtos é que falham.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos cartões, mas define o TTL da CDN em 60 segundos, para que "uma correção chegue aos jogadores em até um minuto". Ela passa em "Uma noite normal" com um p95 de cerca de 110,7 ms e sem erros, e custa cerca de US$ 10.519 por mês: mais que a referência, porque o S3 agora cobra cerca de metade das requisições de pedaços, cerca de 1.470 leituras por segundo (US$ 1.545), e fica cerca de 9% ocupado.

Um TTL de um minuto transforma a CDN em uma simples passagem para a cauda longa. Qualquer pedaço que não seja pedido pelo menos uma vez por minuto expirou antes da próxima requisição, então essa requisição vai para o S3. Com 2.000.000 de pedaços, isso é a maioria deles.

No dia de patch isso a quebra. Os pedaços populares ainda têm acerto de cache, e cerca de 29% dos downloads têm falha de cache, cerca de 16.700 leituras por segundo: o S3 fica 99% ocupado, as filas dele enchem e ele descarta leituras. Cerca de 2,598% das requisições falham, contra um limite de 0,1%, e o p95 sobe para cerca de 322,4 ms. Os jogadores veem os seus downloads travarem.

A lição: uma CDN só protege a origem com as cópias que ainda guarda. Conteúdo que nunca muda sob o seu nome deve ficar em cache o máximo possível, e a atualidade fica a cargo do manifesto pequeno, sem cache, que o cita. Um TTL de 300 segundos ainda passa, com pouca sobra (cerca de 0,058% de erros e o S3 cerca de 86% ocupado); um TTL de 60 não.

## O que o simulador deixa de fora

A largura de banda não é modelada: um pedaço custa uma requisição, sejam quais forem os seus 8 MB, e a CDN cobra a transferência de dados de uma resposta pequena, não de 8 MB. Na vida real, os bytes são o que primeiro se esgota em uma origem, e a conta da CDN é sobretudo transferência de dados. A CDN aqui é um único cache; uma real tem centenas de pontos de presença, cada um com a sua própria cópia, e geralmente um origin shield (uma camada intermediária) para que a origem veja uma falha de cache por pedaço em vez de uma por local. Launchers reais também baixam vários pedaços ao mesmo tempo e retomam depois de uma falha, e muitas lojas distribuem um patch por caches peer-to-peer ou de provedores de internet.

## Coisas para experimentar

- Rode "Dia de patch" na referência com o TTL em uma hora, depois em 300 segundos, depois em 60 segundos. Onde o S3 se esgota?
- Remova a CDN e ligue os launchers direto ao S3. Qual teste falha, e por quanto?
- Compare a linha do S3 na conta com um TTL de uma semana e de um minuto em "Uma noite normal". Qual design é mais barato?
