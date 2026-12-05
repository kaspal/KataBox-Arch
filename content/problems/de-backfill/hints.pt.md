## 1

O warehouse só consegue carregar um certo número de lotes por segundo. Quando o backfill pede mais que o espaço para o qual seu ritmo foi ajustado, alguém precisa esperar. Quem deveria ser, e o que decide a ordem em que o Stream entrega os lotes?

## 2

Um Stream é primeiro a entrar, primeiro a sair: um lote ao vivo espera atrás de cada lote de backfill que já está nele, então um backfill rápido deixa os dashboards desatualizados. Ative "Ao vivo antes do volume (prioridade)" no Stream, para que um lote ao vivo passe na frente de todo lote de backfill na fila; o backfill se acumula no Stream, onde esperar não custa nada. A prioridade não ajuda quando só os lotes ao vivo já são mais do que o warehouse consegue carregar: dimensione o warehouse para a rajada ao vivo, e dê ao Stream partições suficientes e ao Stream Processor slots suficientes para manter todo slot do warehouse ocupado.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go que publicam em um Stream Apache Kafka com 32 Partições e "Ao vivo antes do volume (prioridade)" ativado. Um Stream Processor Apache Flink com 2 instâncias e Concorrência por instância 16 o consome e carrega cada lote em um Data Warehouse Snowflake com 3 Instâncias.
