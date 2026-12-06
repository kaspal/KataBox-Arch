## 1

Uma busca nas últimas 24 horas precisa de 0,1 GB. Quanto o warehouse precisa ler para encontrá-lo, e por quanto tempo isso segura um slot? Chegam duas consultas a cada segundo.

## 2

Uma tabela pode ser dividida pela coluna em que as consultas filtram, para que o warehouse pule as partes de que não precisa. Quando as buscas ficarem rápidas, conte os slots de novo: uma consulta de um ano inteiro ainda lê tudo e segura o seu slot por mais de meio minuto. O que acontece com os slots quando uma auditoria roda muitas delas, ou quando todo mundo busca ao mesmo tempo?

## 3

Ligue Client (Timeout 60.000 ms) → 2 App Servers Go → Google BigQuery (1 instância, Concorrência por instância 32) → Apache Iceberg com Particionamento Por dia, Compactação Diário e Dados armazenados (TB) 0,04.
