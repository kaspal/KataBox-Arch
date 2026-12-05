## 1

O limite de linhas duplicadas é zero, não "poucas". Pergunte o que o processador de streams faz quando reinicia depois de uma queda, e o que o livro-razão vê. Depois pergunte qual configuração torna isso inofensivo em vez de só menor. Calcule também quantas gravações ficam em andamento ao mesmo tempo quando cada gravação leva 300 ms, e em uma tempestade de três vezes os eventos.

## 2

Em uma queda, o processador volta ao último checkpoint e grava de novo cada evento desde então. Um Intervalo de checkpoint mais curto só diminui essa janela: mesmo com 1 s alguns eventos chegam duas vezes. Gravações com o id do evento como chave fazem com que uma segunda gravação do mesmo evento não mude nada, então a repetição custa trabalho, mas nenhuma duplicata. Para a capacidade: 120 eventos/s × 0,3 s são 36 gravações em andamento, antes da fila acumulada que a queda deixa para trás; dê ao processador slots, ao Stream partições e ao warehouse nós para mais do que isso.

## 3

Mantenha 2 App Servers Go e um Stream Apache Kafka com 80 partições. Use um Stream Processor Apache Flink com 2 instâncias, Concorrência por instância 40 e Intervalo de checkpoint 10 s. Grave em um Data Warehouse ClickHouse com 10 instâncias e "Escritas idempotentes (dedup)" ligado.
