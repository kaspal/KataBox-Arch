# Solução comentada

## Para onde vai a carga

Noventa e nove de cada cem requisições pedem um arquivo que é igual para todos e só muda em um deploy. A popularidade é assimétrica: um punhado de arquivos, como a página inicial e o script principal, leva uma grande parcela do tráfego. Isso torna o trabalho fácil de colocar em cache. Só o formulário de contato, 1% do tráfego ou cerca de 15 requisições por segundo, precisa de um App Server e de um banco de dados.

Então a pergunta real não é de quantos servidores você precisa. É quão poucas requisições deveriam chegar a um servidor.

## O design de referência

O Client fala só com uma CDN (CloudFront) com TTL de um dia. Atrás dela, o Object Storage (S3) guarda os arquivos do site. Um acerto de cache é respondido na borda em alguns milissegundos. Uma falha de cache vai para o Object Storage, e a CDN guarda uma cópia quando responde, então o próximo visitante recebe um acerto.

A CDN também encaminha o formulário de contato a um Load Balancer, um App Server Go e o PostgreSQL. Com este volume, um App Server basta.

O design custa cerca de US$ 4.636 por mês. Quase tudo é a CDN: as suas requisições, a US$ 1,00 por milhão neste modelo, e os bytes que ela envia, a US$ 0,085 por GB. O p95 é de cerca de 7 ms.

Conecte o Client só à CDN. Se você também o conectar ao Load Balancer, o tráfego se divide e metade das requisições de arquivos pula a CDN.

## Por que a primeira tentativa quebra

Um primeiro design comum é Client, Load Balancer, dois App Servers Go que servem eles mesmos os arquivos, e PostgreSQL. Custa cerca de US$ 425 e passa em um dia normal com um p95 perto de 17 ms.

O teste oculto "A origem fica lenta" soma 300 ms a cada requisição a App Server e Object Storage dos 10 s aos 50 s. Agora cada requisição de arquivo ocupa uma thread do app por 300 ms. As threads acabam, as requisições ficam na fila, e cerca de 47% delas falham. Com a CDN na frente, o mesmo teste não muda nada visível, porque os acertos de cache nunca chegam à origem.

O outro teste oculto, "Um deploy esvazia a CDN", esvazia a CDN aos 20 s. As falhas de cache vão para o Object Storage enquanto a borda se reabastece, e o p95 sobe para cerca de 32 ms por um tempo, ainda abaixo da meta.

## Coisas para testar

- Encurte o TTL para alguns segundos e observe a carga na origem e o p95 subirem.
- Use um App Server como origem em vez do Object Storage, depois rode o teste da origem lenta de novo.
- Conecte o Client à CDN e ao Load Balancer, e compare a taxa de acerto.
