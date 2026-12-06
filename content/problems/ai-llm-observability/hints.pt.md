## 1

Pelo que a pessoa no chat está esperando? A resposta dela precisa que o trace já esteja no data warehouse? E se o data warehouse tiver um minuto lento, quem deveria perceber: os dashboards ou a pessoa no chat?

## 2

Os dashboards podem estar minutos atrasados, então o trace não precisa chegar ao data warehouse antes de a resposta sair. Repasse-o: o App Server publica o trace em um Stream, que o mantém seguro, e um consumidor o grava no data warehouse no seu próprio ritmo. Assim, um data warehouse lento só deixa os dashboards um pouco atrasados. Dimensione as partições do Stream e o consumidor para o lançamento: cada escrita ocupa um slot do consumidor enquanto o data warehouse demorar.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go, com o Timeout do cliente Web em 30.000 ms. Os App Servers chamam uma Claude API com o Limite de requisições por minuto em 4.000 e o Limite de tokens por minuto em 2.000.000, e publicam cada trace em um Stream Apache Kafka com 12 partições. Um Stream Processor Apache Flink (2 instâncias, Concorrência por instância 8) o consome e grava os traces em um Data Warehouse Snowflake com as configurações padrão.
