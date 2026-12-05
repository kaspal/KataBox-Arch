## 1

Multiplique as séries por dez e divida pelos nós. Quantos nós de Time-Series Database seriam necessários para ficar abaixo do dobro do limite, e quanto eles custariam em relação ao orçamento?

## 2

Você não pode pagar por um banco de dados grande o bastante para um erro que dura 20 segundos. O que você pode fazer é garantir que nada se perca enquanto ele dura. Uma escrita recusada pela qual o agente estava esperando é um lote descartado. Uma escrita recusada tirada de um stream é tentada de novo mais tarde, e o registro fica no stream até ser gravado.

## 3

Atrás de um Load Balancer NGINX, faça um gateway App Server Go (2 instâncias) publicar todo envio em um Stream Apache Kafka com 96 partições. Quatro Celery Workers (concorrência 16, tempo de serviço 5 ms) o consomem e gravam em um Time-Series Database Grafana Mimir com 2 instâncias. O gateway também serve as leituras dos dashboards a partir do banco de dados.
