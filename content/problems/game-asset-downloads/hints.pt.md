## 1

No dia de patch, quantas vezes o armazenamento de objetos precisa enviar o mesmo pedaço? E quando um pedaço nunca pode mudar, por quanto tempo uma cópia dele pode ser guardada?

## 2

Uma CDN só ajuda com os pedaços que ainda guarda. Com 2.000.000 de pedaços, a maioria deles é pedida só de vez em quando: se uma cópia expira depois de um minuto, a próxima requisição desse pedaço volta para o armazenamento de objetos. O armazenamento de objetos tem um limite de leituras que atende ao mesmo tempo, e o dia de patch multiplica os downloads. Garanta que só a primeira requisição de um pedaço, e não uma a cada minuto, chegue a ele.

## 3

Ligue os launchers só a uma CDN (CloudFront), com o S3 como origem dos pedaços, e deixe a CDN repassar as verificações de atualização a um Load Balancer, a uma Update API em Go e ao PostgreSQL. Aumente o TTL da CDN para uma semana (604.800 s): o nome de um pedaço muda sempre que os bytes dele mudam, então uma cópia em cache nunca está errada, e um arquivo corrigido chega aos jogadores pelo novo manifesto, que não fica em cache.
