# Solução comentada

## Para onde vai a carga

Em uma noite normal o pipeline é simples. 400 eventos por segundo, cerca de 0,1 s de trabalho cada no atualizador de rastreamento, então cerca de 40 a 55 eventos estão sendo trabalhados a qualquer momento. Um Stream entrega cada partição a um slot por vez, então as Partições e os slots de consumidor são dimensionados juntos, com folga.

O teste oculto não é sobre carga. Dos 20 s aos 40 s, um quinto dos eventos do serviço de pedidos (cerca de 80 por segundo) é gravado em um esquema que o atualizador de rastreamento não consegue ler. Cada um chega à cabeça da sua partição e fica lá: o consumidor tenta de novo para sempre, e cada evento atrás dele espera. Com 80 eventos ruins por segundo espalhados pelas partições, toda partição tem um em segundos. A reversão aos 40 s interrompe novos eventos ruins, mas não consegue retirar os que já estão no log.

E o serviço de pedidos não vê nada. Suas publicações dão certo. A equipe que fez a mudança não tem nenhum sinal de que algo está errado; o único sintoma é uma tabela de rastreamento que para de se mexer.

## O design de referência

Um AWS ALB envia o tráfego para 2 App Servers em Go (o serviço de pedidos). Eles publicam em um Stream Apache Kafka com 96 Partições e **"Validar esquemas ao publicar (registro de esquemas)" ligado**. 12 Workers Celery (96 slots, um por partição) o consomem e gravam cada evento em uma tabela de rastreamento Amazon DynamoDB. Custa cerca de US$ 1.813 por mês: US$ 840 para os Workers, US$ 655 para o DynamoDB (cobrado por escrita), US$ 153 para o Kafka, US$ 140 para os App Servers e US$ 25 para o ALB.

Em uma noite normal, um evento chega à tabela de rastreamento em cerca de 0,29 s no p95, e os Workers ficam cerca de 55% ocupados. Com 64 Partições e 8 Workers o p95 é o mesmo, mas os Workers ficam cerca de 83% ocupados, com pouca sobra para uma noite movimentada; 96 os mantém perto da metade.

Durante a versão ruim, o registro de esquemas recusa cada evento incompatível na publicação. O serviço de pedidos recebe um erro por ele na hora: cerca de 4,5% das requisições do teste falham, abaixo dos 8% que o teste permite, e falham onde a mudança foi feita. Nenhum evento ilegível entra no stream, então nenhuma partição para: o p95 fica em cerca de 0,29 s, e quando a versão é revertida aos 40 s os erros também param. Os eventos recusados contam como erros, não como perdidos: o serviço de pedidos sabe que não os publicou e pode enviá-los de novo quando for corrigido.

O registro de esquemas é o que transforma a mudança de um produtor em um problema do produtor. Em uma configuração real, o registro também guarda a regra de compatibilidade (backward, forward ou full): um campo novo com valor padrão passa, um campo renomeado ou removido é recusado. Cada equipe continua publicando no seu próprio ritmo, e só uma mudança incompatível é barrada, na porta.

Para o desafio de custo, um design de prova fica em 77% do custo da referência, abaixo da meta de 80%. Ele mantém as 96 Partições e a validação de esquemas, com 1 App Server e 7 Workers (56 slots), o que deixa os consumidores mais carregados.

## Por que a primeira tentativa quebra

A primeira tentativa é o mesmo design sem a validação de esquemas. Custa os mesmos US$ 1.813 e passa em "Uma noite normal" com o mesmo p95 de 0,29 s.

"Uma versão do serviço de pedidos grava um quinto dos seus eventos em um formato novo e é revertida após 20 s" a quebra. Cada evento ruim é aceito pelo stream. Em segundos toda partição fica presa atrás de um, os Workers caem para cerca de 13% ocupados ao longo do teste (eles continuam tentando de novo registros que não conseguem decodificar), e o DynamoDB cobra cerca de US$ 154 por mês em vez de cerca de US$ 629, porque quase nada chega até ele. O p95 chega a cerca de 95 s: os eventos publicados depois dos 20 s esperam até o fim do teste e são contados pela sua idade. O serviço de pedidos não viu nenhum erro (0%), então em uma empresa real ninguém o reverteria por um bom tempo.

Mais consumidores não ajudam. Com 384 Partições e 48 Workers (cerca de US$ 4.333 por mês), o p95 ainda passa de um minuto: mais partições só significam mais partições para bloquear.

O ponto é onde a falha aparece. Sem uma validação, uma mudança incompatível é aceita em silêncio e quebra o pipeline de outra pessoa. Com ela, falha na publicação, na própria taxa de erros do produtor, durante o próprio deploy dele.

## O que o simulador deixa de fora

Não há um card de registro de esquemas: a validação é uma configuração do Stream, e não custa nada aqui. Um registro real é um serviço com sua própria latência (os clientes guardam os esquemas em cache, então normalmente alguns milissegundos na primeira vez) e sua própria disponibilidade. As regras de compatibilidade não são simuladas; o teste simplesmente marca uma parcela dos eventos como incompatível. Um consumidor real também poderia ser reimplantado com o novo esquema, ou encaminhar registros ilegíveis para um tópico de dead-letter manualmente; os dois exigem que alguém perceba primeiro, e um tópico de dead-letter deixaria a tabela de rastreamento sem essas mudanças de estado. Se o conteúdo da tabela de rastreamento está correto não é avaliado.

## Coisas para tentar

- Desligue a validação de esquemas na referência e rode o teste oculto: mesmo design, mesmo custo, um stream que para.
- Dê à primeira tentativa 384 Partições e 48 Workers e rode o teste oculto de novo.
- Com a validação ligada, compare os erros no teste oculto com o limite de 8%, e pense no que a outra equipe veria nos seus dashboards.
