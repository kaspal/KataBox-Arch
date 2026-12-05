## 1

Compare o que um nó de Time-Series Database grava por segundo com o que chega, em um dia normal e quando uma área inteira envia o que guardou offline. Depois conte as séries que cada nó guarda, e multiplique por 10.

## 2

Um banco de dados cheio recusa as escritas; um stream na frente dele as guarda e as entrega em um ritmo que o banco aguenta. Os workers que leem o stream definem esse ritmo, então dimensione-os para o banco de dados, não para a rajada. Para as séries, mais instâncias ajudam duas vezes: cada uma acrescenta seus pontos por segundo, e cada uma guarda uma parcela menor das séries. Planeje as instâncias para que dez vezes as séries ainda fiquem abaixo do limite de cada nó.

## 3

Envie as leituras do App Server Go (2 instâncias) para um Stream Apache Kafka com 192 partições. Seis Workers Celery o consomem (concorrência de 32 por instância, tempo de serviço de 2 ms) e gravam em um Time-Series Database InfluxDB com 3 instâncias a 4.000 pontos por segundo cada. Mantenha os medidores conectados a um IoT Broker EMQX com as 2 instâncias padrão.
