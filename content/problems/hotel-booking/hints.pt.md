## 1

Quase toda requisição é uma busca, e as mesmas poucas buscas voltam de novo e de novo. Algumas reservas disputam os mesmos quartos no mesmo instante. São duas preocupações separadas: onde caem as buscas populares, e quem fica com o último quarto.

## 2

Um mecanismo de busca divide seus dados em shards, e cada busca vai para o shard que a guarda. Adicionar shards espalha muitas buscas diferentes, mas não consegue dividir uma busca popular: ela inteira ainda cai em um único shard. Um cache na frente do mecanismo de busca responde as buscas populares antes que elas cheguem lá. Para as reservas, ler e depois gravar deixa dois viajantes ficarem com o mesmo quarto; uma escrita que falha quando o quarto-noite já está ocupado deixa só um deles vencer.

## 3

Coloque um AWS ALB na frente de 4 App Servers em Go. Adicione um Cache Redis (4 GB, TTL 300 s) na frente de um card Elasticsearch com 4 shards. No card PostgreSQL, ligue "Escritas condicionais (verificar e gravar em um passo)", para que a reserva seja uma única instrução que falha se o quarto-noite estiver ocupado.
