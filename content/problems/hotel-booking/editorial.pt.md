# Solução comentada

## Para onde vai a carga

A 5.000 rps, 4.900 requisições por segundo são buscas e 100 são reservas. As buscas se espalham por 200.000 consultas diferentes, mas não de forma igual: com essa assimetria, a busca mais popular sozinha é perto de 8% delas, quase 400 por segundo. Um mecanismo de busca envia cada busca para o shard que a guarda, então essa busca sempre cai no mesmo shard, não importa quantos shards existam. Quando abrem as reservas de feriado, o tráfego triplica para 15.000 rps: 14.700 buscas por segundo.

As reservas são poucas, mas 20% delas, 20 por segundo, são para os mesmos 10 quartos. No teste do último quarto, as reservas ficam 8 vezes maiores, para 800 por segundo, e 160 delas por segundo disputam esses 10 quartos: cerca de 16 por segundo para cada quarto.

Então a carga se divide em dois problemas separados. As buscas são muitas, repetidas e somente leitura, e as populares se amontoam em um único shard. As reservas dos quartos disputados competem entre si pelo mesmo quarto-noite.

## O design de referência

Um AWS ALB envia os viajantes para 4 App Servers em Go. As buscas seguem cache-aside por um Cache Redis com 4 GB de memória e um TTL de 300 s, na frente de um Elasticsearch com 4 shards. As reservas vão para o PostgreSQL com "Escritas condicionais (verificar e gravar em um passo)" ligado. Isso custa cerca de US$ 1.114 por mês: US$ 500 para o Elasticsearch, US$ 260 para o PostgreSQL, US$ 280 para os App Servers, US$ 49 para o Redis e US$ 25 para o ALB. Em "Uma semana normal" o p95 é de cerca de 27,1 ms, sem erros, e o mecanismo de busca fica cerca de 14% ocupado.

Com escritas condicionais, a reserva é uma única instrução que falha se o quarto-noite já estiver ocupado: por exemplo, uma restrição de unicidade em (quarto, noite), ou `UPDATE … SET booked = true WHERE room = ? AND night = ? AND NOT booked`. O banco de dados verifica e grava no mesmo passo, então quando duas reservas disputam o último quarto, uma vence e a outra recebe "acabou de ser reservado por outra pessoa".

O cache é o que mantém o mecanismo de busca tranquilo. As buscas populares são respondidas pelo Redis e nunca chegam ao Elasticsearch, então nenhum shard vira um ponto quente. O ajuste mostrou por que ele é necessário: sem um cache, até 20 shards de Elasticsearch (US$ 2.500 só para a busca) ainda descartavam cerca de 1% das buscas em uma semana normal, porque a busca mais popular ainda ia para um único shard, e os 4 App Servers enchiam esperando pela busca.

"Abrem as reservas de feriado" triplica o tráfego a partir dos 15 segundos, durante 30 segundos. As buscas extras são em sua maioria as mesmas buscas populares, então o cache as absorve: o p95 é de cerca de 26,1 ms, sem erros.

"Todo mundo quer o último quarto" multiplica as reservas por 8 e não permite nenhum conflito. Toda reserva é simulada neste problema, não uma amostra. A escrita condicional deixa uma reserva vencer cada quarto-noite: o p95 é de cerca de 31,8 ms, com 0 conflitos. Os perdedores recebem uma resposta, não um erro: o quarto acabou de ser reservado por outra pessoa.

O cache pode ficar um pouco desatualizado. Cerca de 22% das buscas vêm de um resultado em cache mais antigo que a última reserva, então uma busca pode mostrar um quarto que acabou de sair. Tudo bem: a busca é só uma indicação, e a reserva é o que decide.

Para o desafio de custo, um design de prova fica em 67% do custo da referência, abaixo da meta de 70%. Ele mantém a mesma forma e a escrita condicional, com menos App Servers, um cache bem menor e menos shards de busca: depois que o cache fica com as buscas populares, o mecanismo de busca tem pouco a fazer.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o mesmo design com as escritas condicionais do PostgreSQL desligadas: o App Server lê a disponibilidade e depois insere a reserva. Custa o mesmo, cerca de US$ 1.114 por mês, e passa em "Uma semana normal" e em "Abrem as reservas de feriado" com os mesmos resultados.

"Todo mundo quer o último quarto" a quebra. 160 reservas por segundo disputam 10 quartos, e muitos pares leem "livre" antes que qualquer um grave. Os dois dão certo: 1.992 reservas duplicadas em uma execução, cada uma um viajante que vai chegar e encontrar o quarto ocupado. O teste não permite nenhuma, então o design falha.

O ponto é este: dois hábitos separados. Coloque em cache as buscas quentes, porque o sharding espalha muitas buscas, mas nunca divide uma busca popular. E deixe o banco de dados recusar a segunda reserva, com uma restrição ou uma escrita condicional, em vez de verificar primeiro e gravar depois.

## O que o simulador deixa de fora

As réplicas do Elasticsearch não são simuladas: a prop de réplicas não muda o resultado. Calendários reais de disponibilidade e reservas de várias noites também não são simulados; aqui uma reserva é uma chave. Bloqueios de pagamento e políticas de overbooking ficam de fora. Um serviço de lock, um lock no Redis ou no etcd, também evitaria reservas duplicadas, mas uma restrição no banco de dados é mais simples.

## Coisas para tentar

- Desligue "Escritas condicionais (verificar e gravar em um passo)" na referência e rode "Todo mundo quer o último quarto". Conte os conflitos.
- Remova o Cache Redis da referência e rode "Uma semana normal". Depois aumente o Elasticsearch para 20 shards e rode de novo: a taxa de erros desaparece?
- Configure o TTL do cache em 30 s e rode "Uma semana normal". Compare as leituras desatualizadas e o quão ocupado fica o mecanismo de busca com um TTL de 300 s.
