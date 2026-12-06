## 1

Rebobinar o job ao vivo coloca um mês de eventos antigos na frente de cada evento novo. Quanto tempo um evento ao vivo espera atrás deles, e o que acontece quando o reprocessamento é acelerado, ou quando um dos processadores que fazem os dois trabalhos vai embora?

## 2

Dê ao reprocessamento o próprio grupo de consumidores: um segundo card Stream Processor que lê os eventos retidos do próprio Stream (os próprios offsets) e grava com o código corrigido, enquanto o job ao vivo continua lendo só os eventos novos. Aí nada que o reprocessamento faça, acelerar ou cair, chega aos eventos ao vivo. Dimensione o lado ao vivo para o pico da noite, e mantenha uma reserva: quando um card Stream Processor ao vivo cai, o outro precisa carregar os eventos ao vivo sozinho.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go que publicam em um Stream Apache Kafka com 16 Partições (Retenção 720 h). Dois Stream Processors Apache Flink, cada um com 2 instâncias (Concorrência por instância 4, Registros por segundo por slot 200), o consomem e gravam no PostgreSQL. Ligue o Scheduler Airflow a um segundo Stream Apache Kafka com 8 Partições, consumido por um terceiro card Flink com 2 instâncias e as mesmas configurações, que grava no mesmo PostgreSQL.
