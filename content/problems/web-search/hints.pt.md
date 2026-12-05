## 1

Duas coisas podem derrubar um mecanismo de busca: uma máquina que para, e uma multidão que faz a mesma pergunta ao mesmo tempo. Se o seu Search Index vive em um card, o que responde às buscas quando esse card se vai? E qual parte do índice responde à consulta mais popular?

## 2

Um Search Index manda cada consulta para o shard que a guarda, então uma consulta popular sempre cai no mesmo shard. Mais shards espalham muitas consultas, mas nunca dividem uma. Coloque um Cache na frente do índice para a cabeça da distribuição: resultados populares de alguns minutos atrás não são problema aqui. Depois mantenha uma segunda cópia do índice, para que perder um nó signifique menos máquinas, não nenhum resultado.

## 3

Um AWS ALB na frente de 8 App Servers Go. As buscas passam em cache-aside por um Cache Redis com 8 GB de memória e TTL de 300 s. Atrás dele, um card Elasticsearch com 6 shards, ligado com Replicar a um segundo card Elasticsearch com 6 shards: as buscas se distribuem entre os dois, e as escritas no índice vão para o primário.
