# Solução comentada

## Para onde vai a carga

Com 400 requisições por segundo, 280 são pedidos de redefinição e 120 são resgates. Cada pedido de redefinição termina em uma chamada ao provedor de e-mail, então o provedor recebe 280 chamadas por segundo, bem abaixo do limite de 600. Quem chama segura um slot para cada chamada: só pela mediana, 280 × 0,15 s mantém cerca de 42 chamadas em andamento, e a cauda lenta, de até 0,8 s, acrescenta mais. Nada disso é trabalho pesado.

Os testes ocultos fazem outras perguntas. Enquanto o provedor fica fora do ar por 30 segundos, chegam cerca de 280 × 30 = 8.400 e-mails de redefinição sem ter para onde ir ainda. E 10% dos resgates caem em 20 tokens sendo abertos ao mesmo tempo: 12 por segundo em um dia normal, 48 por segundo quando há quatro vezes mais resgates. Dois resgates do mesmo token que se sobrepõem podem ambos ler "não usado".

## O design de referência

Um Client passa por um AWS ALB até 2 App Servers Go. Eles guardam os tokens no PostgreSQL com Escritas condicionais ligadas, então o resgate é um único comando: `UPDATE … SET used = true WHERE token = ? AND used = false`. Quem perde uma corrida é recusado de forma limpa, com "este link já foi usado". Para um pedido de redefinição, o App Server publica o e-mail em uma fila RabbitMQ com Máximo de novas tentativas em 10, e 4 instâncias Celery de Mailer com concorrência de 32 a consomem e chamam o provedor. Isso custa cerca de US$ 775 por mês: PostgreSQL US$ 260, os Mailers US$ 280, os App Servers US$ 140, o RabbitMQ US$ 70 e o ALB US$ 25. Em um dia normal, o p95 de conclusão é de cerca de 608 ms, sem erros.

"O provedor de e-mail fica fora do ar por 30 s" tira o provedor do ar a partir dos 20 segundos, em uma execução de 120 segundos, e permite um p95 de 60 segundos. Os e-mails recusados esperam na fila e são tentados de novo depois de 1, 2, 4, 8, 16, 32, 32, 32, 32 e 32 segundos: 191 segundos de espera no total, muito mais do que a queda. Eles saem quando o provedor volta: o p95 é de cerca de 29,5 s, sem erros e sem redefinições perdidas.

"Scanners de e-mail abrem cada link duas vezes" manda quatro vezes os resgates e não permite conflitos, sendo um conflito um token usado duas vezes. Toda corrida por um token tem um vencedor, e o outro resgate é recusado: o p95 é de cerca de 498 ms, sem conflitos.

Não há desafio de custo para este problema: a referência já é enxuta, e nenhum design mais barato encontrado era barato o suficiente para criar um.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa a mesma borda e 2 App Servers Go que enviam o e-mail eles mesmos, em linha, sem fila (um card de worker Celery fica no canvas, sem ligação), e PostgreSQL sem escritas condicionais. Custa cerca de US$ 565 e passa em "Um dia normal" com um p95 de cerca de 452 ms, mais rápido do que a referência porque não há o salto pela fila. Mas mesmo nesse dia normal, 7 tokens foram usados duas vezes. O teste não avalia isso, mas a falha já está lá.

Quando o provedor cai, um envio em linha não tem onde guardar o e-mail. A chamada do App Server falha, e a requisição também: 18,5% das requisições da execução terminam em erro, e 3.532 e-mails de redefinição são contados como perdidos: falharam sem fila para guardá-los e nada nunca vai tentá-los de novo. Quando os scanners de e-mail abrem cada link, o App Server lê o token, vê "não usado" e grava, e um segundo resgate faz o mesmo nesse meio-tempo: 93 conflitos, e o teste falha.

Há duas lições aqui. Um e-mail de redefinição é um trabalho que pode esperar, e uma fila com novas tentativas transforma uma queda em um atraso. Um token de uso único precisa de uma verificação e de uma gravação em um único comando, não "ler e depois gravar".

## O que o simulador deixa de fora

Os tokens não expiram aqui, e não passam por hash antes de serem armazenados. Não há limite de taxa por usuário nos pedidos de redefinição. A entregabilidade dos e-mails e os filtros de spam não são simulados. O scanner de e-mail em si também não é modelado: ele aparece só como mais resgates dos mesmos tokens ao mesmo tempo.

## Coisas para experimentar

- Volte o Máximo de novas tentativas da fila RabbitMQ para 3 (1 + 2 + 4 = 7 segundos de espera) e execute a queda de novo. Quantas redefinições sobrevivem a uma queda de 30 segundos?
- Desligue as Escritas condicionais no PostgreSQL da referência e execute "Um dia normal". Procure tokens usados duas vezes, mesmo com o teste passando.
- Reduza os Mailers para 1 instância e execute a queda de novo. Observe quanto tempo a fila acumulada leva para se esvaziar depois que o provedor volta.
