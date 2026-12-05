# Solução comentada

## Para onde vai a carga

A 20.000 leilões por segundo, o trabalho é esperar os licitantes: um App Server ocupa um slot para cada chamada. Só pela mediana, 20.000 × 0,03 s mantém cerca de 600 slots ocupados, e a cauda dos licitantes, até 90 ms no p99, soma mais. A leitura do perfil no Redis é rápida e soma pouco.

Os testes ocultos tiram essa folga. Quando um licitante grande fica lento, toda chamada aos licitantes leva 80 ms a mais, cerca de 110 ms na mediana. Se o leilão espera por ela, 20.000 × 0,11 s dá cerca de 2.200 slots ocupados ao mesmo tempo, e todo leilão fica mais lento que a meta de 100 ms. No horário nobre, chegam 40.000 leilões por segundo, então mesmo com os 30 ms normais você precisa de cerca de 1.200 slots só para a mediana.

## O design de referência

Um AWS ALB espalha os leilões por 8 App Servers Go, cada um com Concorrência por instância 256 e Timeout da chamada de 60 ms. Eles leem os perfis de um Redis Cache com 16 GB de memória. Isso custa cerca de US$ 780 por mês: US$ 560 pelos App Servers, US$ 195 pelo Redis e US$ 25 pelo ALB. Em uma hora normal o p95 é de cerca de 69 ms e o p99 de cerca de 76 ms, sem erros, e os App Servers ficam cerca de 39% ocupados.

"Um licitante grande fica lento" soma 80 ms aos licitantes a partir dos 20 segundos, por 30 segundos. O p95 sobe para cerca de 76 ms e o p99 para cerca de 82 ms, sem erros: os lances depois de 60 ms são descartados, o leilão fecha a tempo com os lances que tem, e o slot fica livre de novo. Como a etapa dos licitantes é opcional, um lance descartado não é um erro.

"Horário nobre" dobra o tráfego a partir dos 15 segundos, por 30 segundos. 2.048 slots dão conta: o p95 fica em cerca de 69 ms, sem erros.

Para o desafio de custo, um design de prova sai a 72% do custo da referência, abaixo da meta de 75%. Ele mantém o mesmo formato e o mesmo Timeout da chamada, com menos instâncias de App Server e um Redis muito menor.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é 4 App Servers Go com Concorrência por instância 256, sem Timeout da chamada, e o mesmo Redis. Custa cerca de US$ 500 e passa em "Uma hora normal": um p95 de cerca de 76 ms e um p99 de cerca de 102 ms, com os App Servers cerca de 80% ocupados.

Quando um licitante grande fica lento, todo leilão espera por ele. Cada um ocupa um slot de App Server 80 ms a mais, são necessários cerca de 2.200 slots e só existem 1.024, então os slots acabam, as requisições ficam na fila e depois falham: cerca de 28% de erros, com p95 de cerca de 1,1 s. O horário nobre também falha, com cerca de 24% de erros e p95 de cerca de 393 ms: a 80% ocupados em uma hora normal, não há folga para o dobro do tráfego.

A lição é esta: em um leilão, ou em qualquer fan-out com prazo, o participante mais lento define sua latência, a menos que você defina um prazo. Um timeout de chamada transforma um licitante lento em um lance perdido, não em um leilão lento, e libera o slot para o próximo.

## O que o simulador deixa de fora

Os licitantes são uma chamada combinada aqui, não licitantes separados com lances próprios. A receita dos leilões e as taxas de vitória não são simuladas, então um lance descartado simplesmente some. O timeout da própria exchange, a lógica de segundo preço e o controle de ritmo de orçamento também não são simulados.

## Coisas para testar

- Remova o Timeout da chamada da referência e execute "Um licitante grande fica lento" de novo. Observe quão ocupados os App Servers ficam.
- Defina o Timeout da chamada em 30 ms, depois em 95 ms, e compare o p95 e o p99 em uma hora normal.
- Reduza os App Servers para 5 instâncias e execute "Horário nobre" de novo. Quão ocupados eles ficam no pico?
