## 1

Calcule o tamanho do estado do processador: quantas sessões estão abertas em uma janela de 60 s, vezes 128 KB cada. Depois compare com a memória que você deu ao processador. E pergunte o que acontece com a tabela de sessões quando o processador reinicia e precisa refazer o trabalho desde a última vez que salvou o progresso.

## 2

400 cliques por segundo em uma janela de 60 s são 24.000 sessões abertas; a 128 KB cada, são cerca de 2,9 GB. Se isso for mais que Memória × Instâncias, cada registro fica 4 vezes mais lento: tudo bem em um dia tranquilo, lento demais quando os usuários crescem. Em uma queda, o processador volta ao último checkpoint e escreve de novo tudo o que veio depois, então o Intervalo de checkpoint decide quanto é repetido. Escritas que fazem upsert por chave tornam as repetições inofensivas.

## 3

Use um Stream Apache Kafka com 12 partições e um Processador de streams Apache Flink com 3 instâncias, Memória 8 GB, Intervalo de checkpoint 10 s, Janela `sliding`, Duração da janela 60 s, Deslocamento 1 s, Atraso do watermark 5 s e Estado por chave 128 KB. Escreva em um Armazenamento NoSQL ScyllaDB com "Escritas idempotentes (dedup)" ativado. Mantenha 2 App Servers Go na frente.
