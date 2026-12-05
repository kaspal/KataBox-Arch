## 1

Uma réplica em outra região mantém o banco funcionando quando a região do primário morre. Mas no momento da falha, tudo o que o primário confirmou já está nessa réplica? E quando a região do primário só fica isolada, ainda rodando, quem decide qual lado fica com o livro-razão?

## 2

Um lançamento só está seguro depois que outra região o tem, então faça o primário esperar uma réplica antes de confirmar. Com três regiões e uma maioria (um quórum), qualquer região pode cair e as outras duas ainda confirmam lançamentos. Para uma partição de rede, o lado que continua gravando precisa provar que é a maioria: pegue um lock em um Coordination Service com um membro em cada região, e deixe o banco de dados promover uma réplica do lado da maioria. Uma escrita enviada através do corte espera até alguém desistir, então desista rápido.

## 3

Três regiões atrás do Route 53, cada uma com um AWS ALB, um App Server Go de 4 instâncias com Timeout da chamada de 1.000 ms, um Coordination Service etcd de 1 instância (arestas Replicate unem os três) e um membro PostgreSQL (o primário em uma região, com arestas Replicate para as outras duas). Nos três cards de PostgreSQL, coloque "Commit espera por" em "Uma maioria (quórum)", "Tempo de failover" em 5 s e "Failover em uma partição de rede" em "Automático (risco de split-brain)", e ligue "Fencing tokens".
