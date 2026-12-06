## 1

A variante de um usuário tem que ser a mesma em toda visualização de página. Isso significa que ela precisa ser guardada em algum lugar e lida de volta 9.800 vezes por segundo? O que mais dá a mesma resposta para o mesmo usuário todas as vezes?

## 2

Um hash do id do usuário com o id do experimento sempre cai no mesmo bucket, então o App Server pode deduzir a variante só com as regras do experimento, em memória, sem nenhuma chamada. Assim nenhum banco de dados fica na frente de cada visualização de página, e a carga dele e as quedas dele deixam de importar. As exposições são diferentes: elas precisam ser guardadas, mas podem esperar, e o App Server não deveria esperar por um armazenamento lento.

## 3

Não dê aos App Servers nenhum banco de dados para as atribuições, e entregue as regras com um card Config LaunchDarkly ao lado deles. 3 App Servers Go atrás de um AWS ALB aguentam o lançamento. Publique os lotes de exposições em um Stream Apache Kafka com 96 partições, e faça o Kafka Connect (3 instâncias com concorrência de 32) gravá-los em uma Lakehouse Table Apache Iceberg.
