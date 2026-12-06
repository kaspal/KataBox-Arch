# Solução comentada

## Para onde vai a carga

5.000 eventos por segundo chegam aos App Servers, que só os publicam no Stream: essa parte é fácil. O trabalho está no Stream Processor, e ele tem dois limites separados.

O primeiro é o tempo. Uma janela tumbling de 30 segundos com um watermark de 5 s atrasa todo resultado em até 35 s, cerca de 33 s no p95, faça você o que fizer. Isso deixa cerca de 10 s do alvo de 45 s para fila. Um evento que chega ao processador depois que a sua janela fechou está atrasado, a menos que o Atraso permitido ainda o cubra. Eventos web (mediana de 0,3 s, p99 de 3 s) quase nunca estão atrasados. Eventos móveis (mediana de 5 s, p99 de 120 s) muitas vezes estão: um evento no fim da sua janela tem só os 5 s do watermark antes de a janela fechar.

O segundo é a vazão. Um slot trata cerca de 800 eventos por segundo aqui, então 5.000 eventos por segundo precisam de cerca de 6,3 slots ocupados, e os 15.000 do lançamento precisam de cerca de 19. As Partições do Stream limitam quantos slots podem trabalhar.

Os testes ocultos atacam cada limite por vez. "Os celulares voltam a ficar online" multiplica os eventos móveis por 20: 2.000 eventos móveis por segundo, cerca de 29% de todos os eventos em vez de 2%. "Dia de lançamento" triplica todo o tráfego por 40 segundos, a partir dos 20 s de uma execução de 90 s.

## O design de referência

Um AWS ALB envia o tráfego a 4 App Servers Go. Eles publicam os eventos em um Stream Apache Kafka com 32 Partições e leem o dashboard de um Time-Series Database TimescaleDB. Um Stream Processor Apache Flink de 8 instâncias com uma Concorrência por instância de 4 (32 slots, um por partição) consome o Stream: Janela Tumbling, Duração da janela 30 s, Atraso do watermark 5 s, Atraso permitido 180 s. Ele está ligado ao Time-Series Database com uma aresta Query. Isso custa cerca de US$ 1.202 por mês: US$ 560 pelo Stream Processor, US$ 280 pelos App Servers, US$ 184 pelo TimescaleDB, US$ 153 pelo Kafka e US$ 25 pelo ALB.

Em um dia normal o processador fica cerca de 19% ocupado e o tempo até um evento contado fica em cerca de 33,2 s no p95, sem erros. Menos de 0,03% dos eventos em janelas estão atrasados.

O Atraso permitido é dimensionado a partir da distribuição dos atrasos: 180 s é mais que o p99 móvel de 120 s, mesmo para um evento bem no fim da sua janela (5 s + 180 s). Um evento móvel atrasado atualiza a sua janela fechada na hora em vez de ser descartado. Então, quando os celulares voltam a ficar online, a taxa de atrasados fica abaixo de 0,03%, e o p95 fica em cerca de 33,2 s.

O watermark fica em 5 s. Um watermark mais longo também pegaria mais retardatários, mas atrasa todo resultado, não só os atrasados: um watermark de 120 s deixaria toda contagem no dashboard mais de dois minutos para trás.

No dia de lançamento, 15.000 eventos por segundo encontram 32 slots que aguentam cerca de 25.600 por segundo: cerca de 59% ocupados no pico. Não há erros, e o p95 fica em cerca de 33,2 s.

Para o desafio de custo, um design de prova sai por 65% do custo da referência, abaixo da meta de 70%. Ele mantém as 32 Partições e as mesmas configurações de janela, com 2 App Servers e 4 instâncias Flink (16 slots): no pico do lançamento eles rodam acima da capacidade, mas a fila acumulada que formam em 40 s é pequena o bastante para ser escoada sem erros e dentro do alvo de 45 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa a mesma borda e os mesmos App Servers, um Stream Kafka com 12 Partições e um Stream Processor Flink de 3 instâncias com uma Concorrência por instância de 4 (12 slots), com a mesma janela tumbling de 30 s e o mesmo watermark de 5 s, mas o Atraso permitido padrão de 0. Ela custa cerca de US$ 852 e passa em "Um dia normal": o processador fica cerca de 52% ocupado, o p95 fica em cerca de 33,2 s e entre 0,1% e 0,2% dos eventos estão atrasados, todos eles móveis.

Quando os celulares voltam a ficar online, os eventos móveis passam a ser cerca de 29% do tráfego. Todo evento móvel que chega depois do fim da sua janela mais 5 s é descartado das contagens: entre 2% e 4% de todos os eventos em janelas estão atrasados, acima do limite de 1%, e o teste falha como SLO violado. O processador tem capacidade de sobra; as janelas simplesmente fecham cedo demais para esses eventos.

No dia de lançamento, 15.000 eventos por segundo encontram 12 slots que aguentam cerca de 9.600. A partir de cerca de 18 s do pico, a fila acumulada do processador transborda, e cerca de 36% dos eventos de cada segundo são recusados até o pico acabar: 13,6% de erros na execução. Só mais instâncias não ajudariam: as 12 Partições deixariam qualquer slot extra parado.

A questão é esta: uma janela precisa de dois números, não de um. O watermark define quão atualizados estão os resultados; o atraso permitido define quantos eventos atrasados ainda contam. Dimensione o atraso a partir de quão atrasados os seus clientes mais lentos realmente estão, e dimensione slots e partições juntos para o pico.

## O que o simulador deixa de fora

As escritas do processador no Time-Series Database não são enviadas: um evento conta como pronto quando o resultado da sua janela sai do processador (as escritas reais são algumas linhas por métrica por janela). Uma atualização atrasada não é cobrada nem cronometrada como uma escrita extra. Manter janelas abertas durante o atraso permitido custa memória em um processador real; aqui o estado da janela não cresce com ele. O tempo de evento vem de um atraso sorteado para cada evento, não de relógios nos dispositivos, então relógios de celular errados não são simulados. As leituras do dashboard são consultas simples, e as contagens em si não são verificadas: só os eventos atrasados são contados.

## Coisas para tentar

- Defina o Atraso permitido em 60 s e execute "Os celulares voltam a ficar online". Compare a taxa de atrasados com 0 s e 180 s.
- Em vez disso, aumente o Atraso do watermark para 30 s, com um Atraso permitido de 0. Observe tanto a taxa de atrasados quanto o p95.
- Mantenha 8 instâncias Flink, mas coloque o Stream em 12 Partições, e execute "Dia de lançamento".
