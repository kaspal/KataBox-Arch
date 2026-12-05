## 1

Todos compartilham os mesmos servidores. O que impede um tenant de usar todos eles, e o que impede uma funcionalidade lenta de fazer o mesmo?

## 2

Duas proteções separadas. Um limite contado por chave de API deixa cada tenant usar o seu plano e nada mais, então um cliente descontrolado recebe 429 em vez da capacidade de todo mundo. Dentro do App Server, dê a cada dependência a sua própria parte dos slots, para que as requisições esperando um motor de relatórios lento não possam segurar os slots de que as chamadas ao banco de dados precisam.

## 3

Coloque um Rate Limiter entre o Load Balancer e o App Server com limit_rps 50 e burst 100, os números do plano: os buckets dele são por chave de API. No App Server, ligue o bulkhead. Com duas dependências, o banco de dados e o motor de relatórios, cada uma recebe metade dos slots, e uma exportação que encontra a sua metade cheia falha na hora em vez de tirar um slot de todos os outros. Três instâncias Node.js bastam.
