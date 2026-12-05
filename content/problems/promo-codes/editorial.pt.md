# Solução comentada

## Para onde vai a carga

Com 2.000 rps, 1.900 requisições por segundo são consultas e 100 são resgates. As consultas se espalham por 5.000 cupons, mas alguns cupons populares recebem a maioria delas, e os detalhes de um cupom são minúsculos: os 5.000 cabem em um cache pequeno muitas vezes. Os resgates são poucos, mas 30 por segundo caem no mesmo cupom. Quando o teste da influenciadora multiplica o tráfego por 6, são 12.000 rps: 11.400 consultas e 600 resgates por segundo, 180 deles naquele único cupom.

Então a carga se divide em três problemas separados. As consultas são muitas, repetidas e só de leitura. Os resgates no cupom quente disputam a mesma contagem. E tudo o que escreve passa por um único banco de dados primário, que um teste oculto derruba.

## O design de referência

Um AWS ALB envia os compradores para 2 App Servers Go. As consultas passam em cache-aside por um Cache Redis com 0,5 GB de memória e TTL de 60 s. Os dados ficam no PostgreSQL: um primário com "Escritas condicionais (verificar e gravar em um passo)" ativado e um Tempo de failover de 10 s, conectado com uma conexão Replicar a um segundo PostgreSQL com as mesmas configurações. Isso custa cerca de US$ 691 por mês: US$ 260 por PostgreSQL, US$ 140 dos App Servers, US$ 25 do ALB e US$ 6 do Redis. Em um dia normal o p95 é de cerca de 22,3 ms, sem erros.

Com escritas condicionais, o resgate é uma única instrução: `UPDATE … SET uses_left = uses_left - 1 WHERE code = ? AND uses_left > 0`. O banco verifica a contagem e tira um no mesmo passo, então quando dois resgates disputam o último uso, um ganha e o outro recebe "este cupom esgotou".

"Uma influenciadora compartilha um cupom" multiplica o tráfego por 6 a partir dos 15 segundos, por 30 segundos, e não permite nenhum conflito. O cache absorve as consultas extras, os App Servers acompanham, e a escrita condicional mantém o cupom quente dentro do limite: o p95 é de cerca de 21,8 ms, sem erros e com 0 conflitos.

"O primário do banco de dados falha" derruba o primário do PostgreSQL aos 20 segundos, e permite 2% de erros e 98% de disponibilidade. Por cerca de 10 segundos, até a réplica ser promovida, cerca de 5% das requisições por segundo falham. Depois disso a réplica é o novo primário e tudo volta a funcionar. O teste termina com cerca de 0,89% de erros e p95 de cerca de 21,4 ms.

O cache pode ficar um pouco desatualizado. Em um dia normal, cerca de 27,6% das consultas vêm de uma cópia em cache mais antiga que o último resgate do cupom, e cerca de 58% durante o pico da influenciadora, então a contagem de usos restantes mostrada no checkout pode estar um pouco atrasada. Tudo bem: a consulta é só uma indicação, e o resgate condicional é o que impõe o limite.

Este problema não tem desafio de custo. Nenhum design mais barato passou em todos os testes: a referência já é enxuta, e os dois cartões PostgreSQL dela são a maior parte da conta por um motivo.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é a mesma borda e 2 App Servers Go, com um PostgreSQL, sem cache e sem escritas condicionais. Custa cerca de US$ 425 por mês e fica Aceito em "Um dia normal", com p95 de cerca de 29,9 ms. Mas ela já resgata além do limite: 594 conflitos acontecem nessa execução; esse teste só não os avalia.

No teste da influenciadora, ela quebra de dois jeitos ao mesmo tempo. Toda consulta vai para o banco, e o App Server segura a vaga enquanto espera. Em um dia normal os 2 App Servers ficam cerca de 22% ocupados; 6 vezes o tráfego exige cerca de 130% deles. Eles lotam, cerca de 20,6% das requisições falham e o p95 sobe para cerca de 140 ms. Enquanto isso, os resgates de ler e depois escrever disputam o cupom quente: 3.692 conflitos, cada um deles um uso que a loja nunca quis dar.

No teste de failover, cerca de 66,8% das requisições falham. Sem réplica, nada assume quando o primário morre, e toda requisição que precisa do banco falha pelo resto da execução.

A lição é esta: três hábitos separados. Ponha em cache as consultas de leitura predominante. Imponha um limite com uma escrita condicional, não com ler e depois escrever. Mantenha uma réplica para o failover. Cada um resolve uma falha diferente, e nenhum substitui o outro.

## O que o simulador deixa de fora

Um UPDATE condicional real em uma linha pega um lock de linha, então os resgates no cupom quente ficam na fila um atrás do outro; aqui essa serialização não custa tempo extra. Limites por usuário ("um uso por cliente"), datas de validade dos cupons e verificações de fraude também não são simulados.

## Coisas para testar

- Desative "Escritas condicionais (verificar e gravar em um passo)" na referência e execute o teste da influenciadora. Conte os conflitos.
- Remova o Cache Redis da referência e execute o teste da influenciadora de novo. Veja o quanto os App Servers ficam ocupados.
- Defina o TTL do cache em 5 s e execute "Um dia normal". Compare as leituras desatualizadas e o p95 com um TTL de 60 s.
