## 1

Quantas conexões SQL ficam ocupadas ao mesmo tempo se cada busca que falha no cache gasta 200 ms no banco de dados? Agora imagine o triplo de buscas, todas por coisas que ninguém buscou uma hora atrás, então o cache não tem nenhuma delas.

## 2

Uma busca `LIKE '%word%'` faz a mesma leitura completa toda vez; mais cards de banco de dados só dividem esse trabalho, a US$ 260 cada. Um Search Index já fez a leitura com antecedência: cada busca lhe custa um décimo do tempo. E um card de Search Index é um nó, então planeje um segundo.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go. Leia os resultados em cache-aside de um Cache Redis, e em caso de falha de cache busque em um card de Search Index Elasticsearch unido por uma aresta Replicate a um segundo card de Elasticsearch, todos nos valores padrão.
