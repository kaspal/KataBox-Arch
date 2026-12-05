## 1

Um único primário de banco de dados consegue absorver dezenas de milhares de escritas pequenas por segundo, com folga para quando a cidade ficar mais movimentada?

## 2

Particione as escritas de localização em um NoSQL Store, para que cada partição receba só uma fatia dos motoristas. Depois pense no que uma chave muito popular faz: ela sempre cai na mesma partição.

## 3

Use o Cassandra com partições suficientes para que o pico, e bem mais que isso, caiba com conforto; cada partição aguenta cerca de 10.000 escritas por segundo. Mantenha o índice de motoristas próximos em um Cache Redis, e dê aos App Servers folga acima do pico.
