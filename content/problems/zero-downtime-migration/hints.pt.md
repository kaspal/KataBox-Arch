## 1

Conte os 32 slots do primário. Quantos o tráfego ao vivo precisa à noite, e quantos de manhã? Quantos o backfill ocupa se todo executor estiver gravando um bloco ao mesmo tempo?

## 2

A velocidade do backfill é o número de executores dele: cada um mantém cerca de um slot do banco ocupado. Executores demais, e o backfill toma os slots de que o tráfego da manhã precisa. De menos, e ele perde as 6 horas. Calcule o ritmo mais lento que ainda termina a tempo com folga, e dê a ele exatamente esse número de executores.

## 3

Rode o backfill em um cartão Batch Apache Spark no Amazon EMR com 2 instâncias dos 4 executores padrão (8 ao mesmo tempo), ligado ao primário PostgreSQL com uma conexão Consulta. O caminho ao vivo é um AWS ALB e 2 App Servers Go no mesmo primário, com a concorrência dele mantida em 32.
