## 1

Duas zonas de disponibilidade protegem você da falha de um data center. O que protege você quando todas as zonas de uma região falham ao mesmo tempo, ou quando a região está bem mas isolada dos seus clientes?

## 2

Rode o serviço em mais de uma região, cada uma com o próprio Load Balancer, App Servers e uma cópia do banco de dados, e deixe o DNS distribuir os clientes entre elas. As leituras podem ficar na própria região; as escritas ainda precisam chegar ao primário, então confira quanto custa uma escrita entre regiões em relação à meta de p95.

## 3

Coloque o Route 53 na frente de três regiões. Em cada uma, ponha um AWS ALB, um App Server Go com 2 instâncias e um membro PostgreSQL: o primário em uma região e uma réplica em cada uma das outras duas, ligadas com conexões Replicar. Cada App Server fala com o banco de dados da própria região. Uma escrita vinda de outra região atravessa duas vezes, cerca de 150 ms no total, o que ainda cabe abaixo de 250 ms. Quando a região do primário é perdida, uma réplica é promovida.
