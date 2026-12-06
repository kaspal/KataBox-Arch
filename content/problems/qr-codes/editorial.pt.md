# Solução comentada

## Para onde vai a carga

Chegam 2.000 requisições por segundo no pico, e 99,5% delas pedem uma imagem que foi desenhada uma vez e nunca vai mudar. Se toda visualização chega a um App Server, cada uma ocupa um slot pelos 30 ms da renderização mais a leitura no object storage, cerca de 50 ms na mediana. Isso é trabalho real, feito de novo e de novo para uma resposta que é sempre a mesma.

As visualizações são concentradas: um código popular é carregado por milhares de pessoas. Uma campanha deixa isso muito pior. Um e-mail com um código chega a alguns milhões de caixas de entrada, e por um tempo uma única imagem é a maior parte do seu tráfego.

Então a pergunta não é quão rápido você consegue renderizar. É quão raramente você precisa.

## O design de referência

Os clientes são ligados apenas a uma CDN CloudFront, com um TTL de 604.800 s (7 dias, o máximo que ela permite). Um código nunca muda, então não há motivo para deixar uma cópia expirar antes. Atrás da CDN, um AWS ALB envia as falhas de cache e os códigos novos para 2 App Servers Go com um tempo de serviço de 30 ms, que leem e gravam os códigos no S3.

Em um dia normal, isso custa cerca de US$ 6.309 por mês: US$ 5.675 da CDN, US$ 468 do S3, US$ 140 dos App Servers e US$ 25 do ALB. Os App Servers ficam cerca de 25% ocupados. O p95 fica em cerca de 117 ms: a maioria das visualizações é respondida na borda em poucos milissegundos, mas os códigos que ninguém carregou há algum tempo ainda dão falha de cache e pagam a renderização e a leitura.

"Sai um e-mail de campanha" envia 10 vezes o tráfego de 20 s a 40 s, e a popularidade se acentua para um Zipf de 1,4, então um código fica com a maior parte das visualizações. Essas visualizações atingem a CDN: os App Servers caem para cerca de 9% ocupados, e o p95 cai para cerca de 7,2 ms, sem erros.

A CDN é a maior parte da conta, porque cobra por cada requisição que responde e pelos bytes que envia. Essa é a troca: você paga por visualização na borda para nunca pagar por uma multidão na origem. Não há desafio de custo para este problema.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um AWS ALB na frente de 4 App Servers Go com um tempo de serviço de 30 ms, e S3. Toda visualização é renderizada. Custa cerca de US$ 2.525 por mês, a maior parte nas leituras do S3, e passa em "Um dia normal" com os App Servers cerca de 75% ocupados e um p95 de cerca de 185 ms.

A campanha a quebra. A 20.000 requisições por segundo, toda visualização ainda ocupa um slot para uma renderização e uma leitura, e 4 App Servers têm 256 slots. Eles se enchem assim que a campanha começa, as filas transbordam, e cerca de 71,8% das requisições falham, com um p95 de cerca de 921 ms. Não importa que quase toda requisição peça a mesma imagem: os App Servers a desenham de novo toda vez.

A lição: quando algo é feito uma vez e lido muitas vezes, guarde o resultado pronto, o mais perto possível de quem lê. Assim, o número de leitores deixa de importar para a parte que o produz.

## O que o simulador deixa de fora

Uma CDN real tem muitos pontos de borda, e cada um se preenche por conta própria; aqui a CDN é um único cache compartilhado com espaço ilimitado. A CDN cobra a transferência de dados de uma resposta pequena por visualização, não o tamanho real da imagem. Um serviço real muitas vezes renderizaria o PNG uma vez na criação e o armazenaria, de modo que a origem apenas copia um arquivo. O limite de 7 dias no TTL é do cartão; CDNs reais permitem mais.

## O que experimentar

- Ligue os clientes à CDN e ao ALB, e execute a campanha. Metade das visualizações agora pula a borda.
- Reduza o TTL da CDN para 60 s e compare a carga dos App Servers e o p95 em um dia normal.
- Na primeira tentativa, aumente os App Servers até a campanha passar, e compare a conta com a referência.
