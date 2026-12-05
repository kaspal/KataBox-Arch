## 1

Duas coisas acontecem quando uma grande turnê começa a ser vendida. Muito mais fãs olham o mapa de assentos, e toda visualização é uma leitura de 64 KB de um banco de dados. E muitos fãs clicam nos mesmos poucos assentos no mesmo segundo. Onde cada uma dessas coisas cai, e o que decide quem fica com o assento?

## 2

Uma reserva que lê "livre" e depois grava "meu" deixa uma brecha em que outro fã pode fazer o mesmo. O armazenamento precisa fazer a verificação e a escrita em um passo, para que só a primeira escrita ganhe: no Redis, isso é um set-if-not-exists com expiração. O mapa de assentos é uma leitura que pode ter um segundo de atraso, então ele não precisa carregar o primário sozinho: uma cópia do banco de dados pode dividi-lo.

## 3

Coloque um AWS ALB na frente de 6 App Servers Go. Guarde as reservas em um Cache Redis com um TTL de 600 s e "Escritas condicionais (verificar e gravar em um passo)" ligado. Use PostgreSQL ligado com Replicar a um segundo card PostgreSQL como réplica de leitura.
