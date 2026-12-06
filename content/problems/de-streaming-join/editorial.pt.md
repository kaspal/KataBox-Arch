# Solução comentada

## Para onde vai o tempo

Um join em janelas de tempo de evento precisa escolher quanto tempo esperar pelo outro lado. Ele emite os resultados de uma janela quando ela fecha, no fim dela mais o watermark, então a duração da janela e o watermark atrasam todo pedido. Tudo o que chega depois disso, e depois do atraso permitido, fica fora do join.

Pedidos e pagamentos com cartão chegam a poucos segundos da hora do pedido, então qualquer janela os pega. Pagamentos com carteira chegam cerca de 20 s atrasados na mediana e até 180 s no p99. Com uma janela de 5 s e um watermark de 5 s, um pagamento tem entre 5 s e 10 s para chegar: quase todo pagamento com carteira fica de fora. Enquanto as carteiras são 0,3% dos eventos isso fica abaixo do limite de 1%. Durante a promoção, 30 vezes os pagamentos com carteira fazem deles cerca de 8% dos eventos, e a maioria desses chega atrasada.

Há duas maneiras de esperar mais, e elas custam coisas diferentes. Uma janela (ou um watermark) mais longa segura todos os resultados: uma janela de 180 s colocaria todo pedido pago mais de 3 minutos atrás, muito além da meta de 45 s, e guarda 180 s de pedidos no estado. O atraso permitido mantém os resultados de uma janela fechada abertos a atualizações: o pedido é emitido na hora, e um pagamento atrasado o atualiza quando chega. Só os eventos atrasados esperam.

O estado é o outro limite. Uma janela guarda os pedidos feitos nela: 2.500 por segundo × 10 s = 25.000 pedidos abertos × 32 KB ≈ 0,76 GB, muito abaixo de 8 instâncias × 8 GB. Uma janela de 600 s guardaria 1,5 milhão de pedidos, cerca de 46 GB, e transbordaria para o disco, o que deixa todo evento 4 vezes mais lento.

## O design de referência

Um AWS ALB envia os eventos a 2 App Servers Go, que os publicam em um Stream Apache Kafka com 32 partições. Um Stream Processor Apache Flink com 8 instâncias (32 slots, um por partição) faz o join deles com Janela `tumbling`, Duração da janela de 10 s, Atraso do watermark de 5 s, Atraso permitido de 300 s e Estado por chave de 32 KB, com a Memória padrão de 8 GB. Isso custa cerca de US$ 878 por mês: US$ 25 para o ALB, US$ 140 para os App Servers, US$ 153 para o Kafka e US$ 560 para o Flink.

Em uma noite normal o p95 do evento até o resultado do join é de cerca de 14,2 s (até 10 s esperando a janela terminar, mais os 5 s de watermark), e o processador fica cerca de 20% ocupado. O atraso permitido de 300 s é maior que o p99 da carteira, de 180 s, então quase nada chega atrasado.

"Uma promoção da carteira" multiplica os pagamentos com carteira por 30. Eles continuam atrasados para suas janelas, mas cada um atualiza seu pedido quando chega: a taxa de atrasados é de cerca de 0,007%, contra um limite de 1%, e o p95 fica em cerca de 14,2 s.

"Uma venda relâmpago" envia 3 vezes os eventos, 15.000 por segundo, dos 20 s aos 60 s. 32 slots a cerca de 800 eventos por segundo cada aguentam até cerca de 25.600: o processador fica cerca de 37% ocupado no pico, e o p95 não se mexe.

Para o desafio de custo, a busca encontrou um design a cerca de 68% do custo do design de referência (US$ 598): as mesmas configurações com 4 instâncias Flink (16 slots). A meta é 70% do custo do design de referência.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum tem os mesmos cards e a mesma capacidade, mas uma janela pequena: Janela `tumbling` com uma Duração da janela de 5 s e sem atraso permitido ("os pagamentos chegam em segundos"). Ela custa os mesmos US$ 878 e passa em "Uma noite normal": os resultados são até mais rápidos, um p95 de cerca de 9,5 s, e cerca de 0,47% dos eventos chegam atrasados, abaixo do limite de 1%. Nada mostra que quase todo pagamento com carteira está sendo mandado para a revisão manual.

Durante a promoção da carteira os pagamentos com carteira são 30 vezes mais, e a taxa de atrasados salta para cerca de 6,1%, seis vezes o limite (veredito "SLO violado"): milhares de pedidos pagos marcados como não pagos, e uma fila de revisão que não consegue acompanhar. A venda relâmpago não a quebra: o problema não é capacidade, mas quanto tempo o join espera.

A questão é esta: em um join em streaming, o lado lento decide quanto tempo você espera, e a ferramenta certa é a que faz só os eventos lentos esperarem. Leia a distribuição de atrasos de cada stream, cubra a cauda do lado lento com atraso permitido, mantenha a janela curta pela atualidade, e verifique se o estado da janela cabe na memória.

## O que o simulador deixa de fora

O simulador não emparelha os registros: ele decide para cada evento se a janela dele ainda estava aberta, então "atrasado" aqui significa "ficou fora do join". O atraso permitido não custa memória aqui, enquanto um processador real guarda o estado de uma janela até o atraso dela acabar; com 300 s de atraso permitido um job real guardaria mais estado do que a janela sozinha, o que vale verificar contra a memória. Um join real também seria, com mais frequência, um interval join (um pedido unido aos pagamentos dentro de alguns minutos dele) do que uma janela tumbling. Os atrasos são sorteados de uma distribuição fixa; uma queda de provedor que segura toda confirmação por minutos não é modelada. A fila de revisão manual não é simulada: é para onde vão os eventos atrasados.

## Coisas para testar

- Dê à primeira tentativa um Atraso permitido de 300 s e rode a promoção de novo: a janela pequena para de mandar pagamentos com carteira para a revisão.
- Monte o design do desafio (4 instâncias Flink) e rode a venda relâmpago: compare quão ocupado o processador fica com os 37% do design de referência.
- Calcule o estado de uma janela de 600 s (1,5 milhão de pedidos × 32 KB) e compare com Memória × Instâncias.
