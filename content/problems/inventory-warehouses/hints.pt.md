## 1

Duas coisas diferentes dão errado com um produto popular. Sua página é lida milhares de vezes por segundo, e todas essas leituras são de um único registro que fica em uma única partição. E seus pedidos disputam entre si as mesmas poucas contagens. Qual dessas mais partições podem resolver, e qual não?

## 2

Mais partições espalham muitos registros diferentes, mas um registro popular continua caindo em uma única partição. Leituras que podem ter alguns segundos de atraso nem precisam chegar à tabela: responda-as a partir de um cache. Escritas não podem ir para o cache, então dê à tabela partições suficientes para os pedidos durante um lançamento. Para a disputa, uma escrita que só tem sucesso se a contagem ainda for a que você leu (ou ainda estiver acima de zero) deixa só um pedido levar a última unidade.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go. Leia o estoque através de um Cache Redis com um TTL de 5 s. Use DynamoDB com 16 partições e "Escritas condicionais (verificar e gravar em um passo)" ativado.
