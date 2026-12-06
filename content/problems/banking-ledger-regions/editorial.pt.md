# Solução comentada

## Para onde vai a carga

A 2.000 requisições por segundo, 1.400 são leituras de saldo e 600 são lançamentos. A capacidade não é a parte difícil: cada membro PostgreSQL fica abaixo de 10% ocupado. A parte difícil é do que depende um lançamento confirmado.

Com replicação assíncrona, o primário confirma um lançamento assim que ele está no seu próprio disco e o envia às réplicas cerca de 50 ms depois. A 600 lançamentos por segundo, cerca de 30 lançamentos confirmados estão sempre nesse intervalo. Se a região do primário morre, eles morrem com ela. O failover traz o banco de volta, mas não traz esses lançamentos de volta.

A cura tem um preço, e ele é latência. Um commit que espera outra região espera uma ida e volta entre regiões, cerca de 140 ms. Lançamentos das duas regiões sem o primário também atravessam até ele e voltam. É por isso que o requisito permite um p95 de 800 ms.

## O design de referência

O Route 53 distribui os apps e as agências do banco por três regiões: us-east, us-central e us-west. Cada região tem um AWS ALB, uma Ledger API Go de 4 instâncias, um membro etcd de 1 instância e um membro PostgreSQL. O primário fica em us-east, conectado com arestas Replicate aos membros das outras duas; os três cards de etcd são unidos por arestas Replicate em um único cluster. Isso custa cerca de US$ 1.926 por mês: US$ 840 pelos App Servers, US$ 780 pelo PostgreSQL, US$ 210 pelo etcd, US$ 75 pelos ALBs e US$ 21 pelo DNS.

Cada mudança em relação ao padrão tem um motivo:
- **"Commit espera por" é "Uma maioria (quórum)".** Um lançamento só é confirmado depois que dois dos três membros o têm. Quando uma região inteira cai, as outras duas ainda guardam todos os lançamentos confirmados, e continuam sendo maioria, então continuam confirmando novos. Com só duas regiões, o membro promovido não tem mais ninguém para confirmar os seus commits: todo lançamento trava depois do failover, e "A região do primário apaga" falha com cerca de 24,6% de erros.
- **"Tempo de failover" é 5 s.** Um commit em quórum não perde nada no failover, então não há motivo para esperar os 30 s padrão do PostgreSQL antes de promover. Com 30 s, "A região do primário apaga" ainda passa com cerca de 8,1% de erros, mas o teste de partição falha com cerca de 13,4%.
- **"Failover em uma partição de rede" é "Automático (risco de split-brain)", com um lock do etcd.** Quando a região do primário fica isolada mas ainda rodando, o padrão espera o primário morrer, o que nunca acontece: nenhum lançamento dá certo por 30 segundos, e o teste de partição falha com cerca de 13,4% de erros. O failover automático promove uma réplica do outro lado; os lançamentos ali carregam um lock do etcd, que só um lado com dois dos seus três membros consegue obter, então o novo primário é o da maioria. Sem o lock, o mesmo design falha com cerca de 13.477 conflitos: lançamentos aceitos por um primário que ninguém elegeu.
- **"Fencing tokens" estão ligados.** O banco de dados verifica que uma escrita vem de um detentor atual do lock, e não de um cujo lado perdeu a maioria depois de recebê-lo. Nestes testes ele nunca precisa recusar uma: o commit em quórum já impede o primário isolado de confirmar qualquer coisa, e desligar o fencing dá os mesmos números. Não custa nada, e é a proteção para o caso que os testes não cobrem.
- **A Ledger API tem 4 instâncias e um "Timeout da chamada" de 1.000 ms.** Um lançamento vindo de outra região ocupa o slot do seu App Server durante toda a ida e volta, então os App Servers dessas regiões ficam cerca de 36% ocupados em um dia normal. Durante uma partição, uma escrita enviada ao primário isolado não recebe resposta; sem o timeout da chamada, ela ocupa o slot até o cliente desistir depois de 5 s, os App Servers enchem, e o teste de partição falha no p95 (cerca de 1,1 s, com cerca de 6% de erros).

Em "Um dia útil normal" o p95 é de cerca de 443 ms, sem erros. "A região do primário apaga" derruba us-east aos 30 segundos, de vez, em uma execução de 120 segundos. Os lançamentos falham até os health checks perceberem e o failover de 5 s promover uma réplica: cerca de 1,7% de erros, um p95 de cerca de 443 ms e nada perdido. "A região do primário fica isolada por 30 s" separa us-east dos 20 aos 50 segundos: cerca de 3,0% de erros, um p95 de cerca de 596 ms e nenhum conflito.

Para o desafio de custo, um design de prova fica em 59% do custo da referência, abaixo da meta de 60%. Ele mantém os três membros do quórum, em Aurora PostgreSQL, mas não roda App Servers em us-east: essa região só guarda o primário, e o tráfego do banco entra por us-central (2 instâncias) e us-west (3). Sem escritores do lado do primário, uma partição ali não tem ninguém para deter, então ele se vira com um card de etcd não unido em cada uma das outras duas regiões. É uma troca: uma região inteira de computação some, e o lock deixa de representar a maioria de qualquer coisa.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é o design multirregião de "Sobreviver à queda de uma região": as mesmas três regiões atrás do Route 53, cada uma com um ALB, uma Ledger API Go de 3 instâncias e um membro PostgreSQL, com réplicas assíncronas e todas as props do banco de dados no padrão. Custa cerca de US$ 1.506 por mês, e em um dia normal é mais rápido que a referência: um p95 de cerca de 161 ms, porque nenhum commit espera outra região.

"A região do primário apaga" a quebra na única coisa que um banco não pode aceitar. A réplica em us-central é promovida depois de 30 segundos e o banco volta, com cerca de 8,1% de erros, dentro dos 10% do teste. Mas cerca de 28 lançamentos que us-east tinha confirmado ainda estavam a caminho das réplicas quando ela morreu. Estão perdidos: os clientes ouviram "pronto", e o novo primário não tem registro deles.

A partição também a quebra: o primário está vivo mas fora de alcance, nada é promovido, e nenhum lançamento dá certo por 30 segundos. Cerca de 10,6% das requisições falham.

A questão é esta: uma réplica em outra região deixa o banco disponível depois de um desastre, não durável durante ele. Durabilidade exige que o commit espere outra região, e sobreviver a qualquer região exige três delas e uma maioria. Decidir quem pode gravar durante uma partição também exige uma maioria, por meio de um lock de quórum, para que o lado isolado não consiga manter um livro-razão próprio.

## O que o simulador deixa de fora

O simulador conta os lançamentos perdidos no failover; um banco real só os encontra quando concilia. Ele não move um primário de volta depois de uma falha, e a região do primário antigo voltando e se atualizando não é simulada. Bancos de dados com quórum reais (Spanner, CockroachDB ou PostgreSQL com standbys síncronos) diferem na forma como elegem um novo primário; aqui o etcd faz esse papel. Dados enviados entre regiões não são cobrados. Sagas e bloqueios entre contas, e a contabilidade dos próprios lançamentos, não fazem parte do modelo.

## Coisas para testar

- Volte "Commit espera por" para "Nenhum" nos três cards de PostgreSQL e rode "A região do primário apaga". Conte os lançamentos perdidos.
- Apague us-west e rode o mesmo teste: o membro sobrevivente não tem mais ninguém para confirmar os seus commits.
- Remova os cards de etcd da referência e rode o teste de partição. Conte os conflitos.
