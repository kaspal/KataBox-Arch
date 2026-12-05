## 1

Toda chamada de API precisa de uma verificação de chave, e uma chave muda talvez uma vez em meses. O que acontece com o banco de dados quando o número de chamadas de API triplica por meio minuto?

## 2

Guarde as respostas recentes em um Cache, para que a maioria das verificações nunca chegue ao banco de dados. Depois pense em quanto tempo uma chave em cache pode viver: cada segundo de TTL é um segundo em que uma chave revogada ainda pode ser aceita.

## 3

Coloque um Load Balancer na frente de um Go App Server com 8 instâncias. Faça-o ler primeiro um Cache Redis, com o TTL reduzido para 2 segundos, e recorrer a um único banco de dados PostgreSQL. Um TTL de 30 segundos já deixa passar chaves revogadas demais quando muitas chaves são revogadas de uma vez.
