## 1

A tabela de IP inteira é pequena, e ninguém escreve nela enquanto o serviço roda. O que isso deixa barato que seria difícil com dados que as pessoas alteram? E o que acontece com quem chama se o único lugar que a guarda sumir?

## 2

Coloque uma cópia completa da tabela na memória em duas regiões, cada uma com seu próprio Load Balancer e App Servers, e deixe o DNS com health checks mandar quem chama para as regiões que respondem. Quando uma região se perde, a outra recebe todo mundo, então dimensione cada região para carregar o pico inteiro, e a hora mais movimentada por cima dele, sozinha.

## 3

Coloque o Route 53 com TTL de 30 s na frente de duas regiões, us-east e eu-west. Em cada uma, coloque um AWS ALB, App Servers Go com 6 instâncias e um Redis Cache com 2 GB de memória e TTL de 0, para que os dados nunca expirem. Cada App Server lê do Cache da própria região. 6 instâncias mantêm os apps de cada região abaixo de um terço ocupados em um dia normal, então qualquer uma das regiões pode receber todo o tráfego quando a outra apaga.
