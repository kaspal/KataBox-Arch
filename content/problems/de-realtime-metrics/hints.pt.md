## 1

Uma janela não pode esperar para sempre pelos retardatários, mas um celular pode chegar dois minutos atrasado. O que acontece com um evento que chega depois que a sua janela fechou? E quando chegam três vezes os eventos, quantos deles o processador consegue receber de uma vez?

## 2

Dimensione o Atraso permitido a partir da distribuição dos atrasos, não a partir do watermark: os eventos móveis chegam até 120 s atrasados no p99, então deixe uma janela fechada aceitar atualizações por mais tempo que isso. Mantenha o Atraso do watermark curto, porque cada segundo dele é somado a todo resultado. Para a vazão, conte slots: cerca de 800 eventos por segundo cada, e as Partições do Stream limitam quantos podem trabalhar.

## 3

Coloque um AWS ALB na frente de 4 App Servers Go que publicam em um Stream Apache Kafka com 32 Partições e leem o dashboard de um Time-Series Database TimescaleDB. Consuma o Stream com um Stream Processor Apache Flink de 8 instâncias com uma Concorrência por instância de 4: Janela Tumbling, Duração da janela 30 s, Atraso do watermark 5 s, Atraso permitido 180 s. Ligue o processador ao Time-Series Database com uma aresta Query.
