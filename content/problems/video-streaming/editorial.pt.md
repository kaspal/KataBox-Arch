# Solução comentada

## Para onde vai a carga

A 4.000 requisições/s, cerca de 3.960 são reproduções de segmentos e cerca de 40 são envios. As reproduções são baratas uma a uma, mas são muitas e muito repetitivas: com Zipf 1,1 sobre 500.000 segmentos, os mesmos segmentos populares são pedidos de novo e de novo. Os segmentos nunca mudam depois de gravados, então são ideais para uma CDN com um TTL longo. Os envios são o oposto: poucos, mas cada um precisa de cerca de 400 ms de transcodificação. Esse trabalho não pode ficar no caminho de nada que um espectador esteja esperando.

## O design de referência

O Client fala com uma CDN (CloudFront) com um TTL de um dia. As falhas de cache de segmentos vão para o Object Storage (S3), que guarda todas as versões. A CDN encaminha os envios para um Load Balancer na frente de 2 servidores de Upload API em Go. Cada envio é gravado no S3 e publicado em uma Queue SQS, e 8 Transcoder Workers esvaziam a Queue e gravam as versões de volta.

Isso custa cerca de US$ 13.361 por mês, a maior parte com a CDN, pelas requisições e pelos bytes que ela envia. O p95 fica em cerca de 7 ms, porque quase toda reprodução termina na borda. Ele aguenta a estreia da temporada, que manda 10 vezes o tráfego por 20 segundos com segmentos ainda mais quentes (Zipf 1,4): segmentos mais quentes só aumentam a taxa de acerto da CDN. Também aguenta a avalanche de envios, quando os envios chegam a 6 vezes o ritmo normal: a Queue cresce um pouco, e os espectadores nunca percebem.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é um Load Balancer na frente de 3 servidores de vídeo em Go que servem os segmentos eles mesmos e também executam o caminho de envio. Em uma noite normal ela passa com um p95 perto de 17 ms. Na estreia, 40.000 requisições por segundo caem em 3 servidores sem nenhuma borda para absorvê-las. Eles ficam sem vagas, o trabalho fica na fila, e cerca de 24% das requisições falham.

## Coisas para testar

- Baixe o TTL da CDN para alguns segundos e observe a taxa de acerto e a carga na origem no teste visível.
- Substitua o S3 atrás da CDN pelos 3 servidores em Go. A estreia ainda passa?
- Reduza os Transcoder Workers para 2 e execute a avalanche de envios. Quem espera, e alguém falha?
