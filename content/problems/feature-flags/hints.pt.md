## 1

Quase toda requisição faz a mesma pequena pergunta sobre os mesmos poucos milhares de flags, e a resposta raramente muda. Cada uma precisa mesmo chegar ao banco de dados?

## 2

Coloque um cache na frente do banco de dados (cache-aside) e deixe as entradas expirarem após um tempo fixo. Esse tempo é o compromisso: quanto mais uma entrada vive, menos leituras chegam ao banco de dados, mas mais uma mudança demora a aparecer. Um cache que ainda guarda os flags também continua respondendo enquanto o banco de dados está fora.

## 3

Adicione um Cache Redis e defina o TTL em poucos segundos, uns 3, em vez dos 300 padrão: assim uma mudança aparece em segundos, e o banco de dados vê apenas um fio de falhas de cache. Mantenha os App Servers Go e um PostgreSQL primário com uma réplica ligada por uma aresta Replicate. Sem o cache, um membro do PostgreSQL atende cerca de 20.000 consultas por segundo, muito abaixo de 60.000.
