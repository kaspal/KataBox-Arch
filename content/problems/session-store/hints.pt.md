## 1

Toda requisição precisa do armazenamento de sessões, e não há nada atrás dele. O que acontece com o site se esse único cartão parar de responder?

## 2

Mantenha os App Servers intercambiáveis e espalhe-os por mais de um cartão, para que perder um ainda deixe o suficiente. Depois dê ao armazenamento de sessões uma segunda cópia que possa assumir quando a primeira falhar.

## 3

Coloque um Load Balancer na frente de dois cartões App Server Node.js com 5 instâncias cada. Faça do armazenamento de sessões um Cache Redis grande o bastante para 2 milhões de sessões de 2 KB, com TTL de um dia, e conecte a ele um segundo Redis com uma conexão Replicar. Quando o primário morre, a réplica é promovida depois do tempo de failover.
