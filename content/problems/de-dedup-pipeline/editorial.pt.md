# Solução comentada

## Para onde vai a carga

40 eventos por segundo é pouco trabalho para o serviço de ingestão e para o Kafka. O trabalho são as gravações: cada evento vira uma linha no warehouse, e uma gravação leva cerca de 300 ms. Com 40 eventos por segundo são 40 × 0,3 = 12 gravações em andamento em média; na tempestade de novas tentativas, com 120 eventos por segundo, são 36, mais a fila acumulada que a queda deixa. Um slot do Stream Processor espera a sua gravação, então o processador precisa de tantos slots, o Stream de tantas partições (um evento por partição de cada vez), e o warehouse de tantos lugares de gravação (8 por nó).

Depois há a queda, e o único número que não pode ser outra coisa além de zero. Um processador de streams salva o seu progresso (a sua posição no stream e o seu estado) a cada checkpoint. Quando ele morre, reinicia do último checkpoint e processa de novo tudo o que veio depois. Esses eventos já foram gravados uma vez, então sem proteção eles chegam ao livro-razão uma segunda vez: um cliente cobrado duas vezes. Um Intervalo de checkpoint mais curto reduz quanto é repetido, mas nunca chega a zero, porque a queda pode vir um instante depois de qualquer checkpoint. Só o destino pode tornar a repetição inofensiva: uma gravação com o id do evento como chave (um upsert, ou o warehouse descartando uma linha que já tem) transforma a entrega "pelo menos uma vez" em um efeito de exatamente uma vez.

## O design de referência

2 App Servers Go gravam os eventos em um Stream Apache Kafka com 80 partições. Um Stream Processor Apache Flink com 2 instâncias e Concorrência por instância 40 (80 slots, um por partição) o lê, com Janela `none` e Intervalo de checkpoint 10 s. Ele grava cada evento em um Data Warehouse ClickHouse com 10 instâncias (80 gravações ao mesmo tempo, cerca de 265 por segundo) e "Escritas idempotentes (dedup)" ligado. Isso custa cerca de US$ 4.193 por mês: US$ 140 pelos App Servers, US$ 153 pelo Kafka, US$ 1.400 pelo Flink e US$ 2.500 pelo ClickHouse.

Em um dia normal o p95 do evento até o livro-razão fica em cerca de 0,67 s, e o processador e o warehouse ficam cada um cerca de 17% ocupados.

"O processador de streams cai" derruba o Stream Processor aos 50 segundos, por 10 segundos, em uma execução de 120 segundos. Os eventos esperam no Kafka e nada se perde. Ao reiniciar, o processador repete a partir do último checkpoint e grava esses eventos de novo, mas o warehouse os deduplica, então o livro-razão não conta duplicatas. O p95 sobe para cerca de 5,8 s enquanto a fila acumulada esvazia.

"Uma tempestade de novas tentativas" envia 3 vezes os eventos (120 por segundo) dos 30 s aos 60 s, e derruba o processador aos 45 s, no meio dela. A repetição é maior, e de novo o destino a absorve: nenhuma duplicata. A fila acumulada da tempestade e da queda juntas leva um tempo para esvaziar, e o p95 chega a cerca de 11,2 s, bem abaixo do limite de 30 s. Um design menor, com 6 nós de warehouse, 48 slots e 48 partições, dá conta em um dia normal e durante a queda, mas não aqui: o p95 dele sobe para cerca de 40 s. Com 8 nós, 64 slots e 64 partições ele chega a cerca de 22 s, e em algumas execuções a mais de 30 s: perto demais do limite para contar com ele.

O Intervalo de checkpoint de 10 s não muda a contagem de duplicatas aqui (o dedup a deixa em zero com qualquer intervalo). Ele define quanto trabalho uma queda refaz e, em um cluster real, quanto tempo a recuperação leva e quanto custa um checkpoint; 10 s é um meio-termo comum.

Para o desafio de custo, a busca encontrou um design com cerca de 43% do custo da referência (US$ 1.783): um App Server, uma instância Flink de 32 slots e 4 nós ClickHouse, ainda com dedup, e as 64 partições do Stream. A meta é 55% do custo da referência. Funciona porque a tempestade dura só 30 s e o Kafka guarda a fila acumulada; ele tem bem menos margem para uma tempestade mais longa.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem a mesma forma e a mesma capacidade, e conhece as quedas: "faça checkpoint com frequência e pouco é repetido". Ela define o Intervalo de checkpoint em 5 s e deixa "Escritas idempotentes (dedup)" desligado. Custa os mesmos US$ 4.193 e passa em "Um dia normal" com um p95 de cerca de 0,67 s: sem queda, não há nada para repetir.

Em "O processador de streams cai", o processador reinicia de um checkpoint de poucos segundos atrás e grava esses eventos de novo: cerca de 186 linhas duas vezes no livro-razão (veredito "Requisições descartadas"; o limite é 0). Na tempestade de novas tentativas o processador está mais ocupado quando morre, então os mesmos poucos segundos guardam mais eventos: cerca de 599 duplicatas.

Fazer checkpoint com mais frequência não resolve. Com 1 s, a queda ainda deixa cerca de 32 duplicatas e a tempestade cerca de 115. Com 60 s (o padrão) são cerca de 1.955 e 2.954, porque a queda vem antes do primeiro checkpoint e tudo desde o início é repetido. O intervalo define quantos clientes são cobrados duas vezes, nunca se isso acontece.

A lição é esta: um processador de streams com checkpoints entrega cada registro pelo menos uma vez, e depois de uma queda alguns registros mais de uma vez. "Exatamente uma vez" não é uma propriedade da entrega, mas do efeito: torne o destino idempotente, com a chave em um id que o evento carrega desde o início, e as repetições não mudam nada. Depois dimensione o pipeline para que a repetição e a tempestade esvaziem a tempo.

## O que o simulador deixa de fora

O simulador não acompanha os ids dos eventos. No mundo real, as novas tentativas dos produtores reenviam o mesmo evento, e esses reenvios também são duplicatas; o mesmo destino idempotente, com o id do evento como chave, os absorve. Aqui uma tempestade de novas tentativas é modelada honestamente como o que o simulador consegue contar: três vezes o tráfego (mais carga) mais uma queda durante ela. As duplicatas só são contadas a partir da repetição de um processador de streams depois de uma queda. Destinos transacionais de exatamente uma vez (o commit em duas fases do Flink, as transações do Kafka) não são simulados; o dedup no destino é o único jeito de chegar a zero aqui. O dedup é modelado como gratuito: upserts reais ou engines de tabela que deduplicam custam alguma velocidade de gravação e armazenamento, e o ReplacingMergeTree do ClickHouse só remove as repetições quando junta as partes. Os checkpoints não custam nada aqui, e a recuperação depois de um reinício (restaurar o estado, rebobinar o stream) não leva tempo. Gravar uma linha por evento em um warehouse é uma simplificação; pipelines reais agrupam as gravações em lotes, o que muda o dimensionamento, mas não a lição.

## Coisas para experimentar

- Desligue o dedup na referência e rode a queda com um Intervalo de checkpoint de 1 s, 10 s e 60 s. As duplicatas diminuem com o intervalo, mas nunca chegam a zero.
- Dê à referência 6 nós de warehouse, 48 slots e 48 partições e rode a tempestade de novas tentativas. Passa na queda, mas a fila acumulada da tempestade leva o p95 a cerca de 40 s.
- Monte o design do desafio (um App Server, uma instância Flink com 32 slots, 4 nós ClickHouse) e veja quão perto do limite chega o p95 dele na tempestade.
