## 1

Os eventos de uso chegam no horário; o processador nem sempre. Se o job parar por uma hora, onde esperam os eventos da hora que estava em andamento, e quando a janela deles fecha? O que acontece com um evento que chega à sua janela depois disso?

## 2

Há dois ajustes, e eles custam coisas diferentes. Um Atraso do watermark maior mantém toda janela aberta por mais tempo, então toda linha de fatura sai mais tarde: um watermark longo o suficiente para cobrir uma queda de uma hora quebra a meta de 50 s em um dia normal. O Atraso permitido não custa nada em um dia normal: uma janela fechada ainda aceita atualizações por esse tempo, e só os eventos que precisam dele esperam. Dimensione-o para a queda mais longa que você planeja, mais o tempo para se recuperar.

## 3

Um AWS ALB na frente de 2 App Servers Go publicando em um Stream Apache Kafka com 8 Partições. Um Stream Processor Apache Flink com as 2 instâncias padrão e 4 slots cada o consome: Janela Tumbling, Duração da janela 30 s, o Atraso do watermark padrão de 5 s e um Atraso permitido de 60 s (duas horas reais). Ligue-o a um SQL Database PostgreSQL com uma conexão Consulta.
