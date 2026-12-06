# Solução comentada

## Para onde vai a carga

Todos os números estão em tempo simulado: 1 s representa 30 segundos reais. O trabalho é de 3.200 segundos-executor em 2.000 tarefas. Se fosse uniforme, 32 executores o fariam em cerca de 100 s mais o overhead das tarefas. Não é uniforme. Os tamanhos das tarefas seguem as transações dos lojistas (uma assimetria Zipf de 1,0 sobre 2.000 grupos de lojistas), então a tarefa da plataforma de transporte tem 3.200 ÷ 8,18 ≈ 391 segundos-executor, e as seguintes cerca de 196, 130 e 98 s.

Uma tarefa roda em um executor. Por maior que seja o cluster, o trabalho não pode terminar antes dessa tarefa de 391 s, vezes o seu ruído, mais o tempo que ela esperou um executor. Em uma noite comum isso não é problema: 720 s são quase o dobro da tarefa quente. Quando o arquivo de liquidação chega quatro horas atrasado, a janela é de 240 s, e só a tarefa quente já é mais longa que isso. Nenhum tamanho de cluster muda isso; só o tamanho da tarefa muda.

## O design de referência

Um card de Batch Compute Apache Spark no Amazon EMR com 8 instâncias e 4 executores por nó (32 executores) e **"Salting (dividir tarefas quentes)" em 16**, conectado com Query a um card de Object Storage Amazon S3 (o arquivo de liquidação e o extrato do livro-razão) e com Query a um card de Data Warehouse Snowflake (os resultados). Custa cerca de US$ 1.784 por mês: US$ 1.400 pelos 8 nós, US$ 381 pelo Snowflake, que só cobra enquanto está acordado para receber as escritas, e US$ 3 pelo S3.

O salting em 16 divide cada uma das 20 maiores tarefas (o 1% do topo) em 16 pedaços iguais. A tarefa da plataforma de transporte vira 16 pedaços de cerca de 24 s, e nenhuma tarefa do trabalho é mais longa que isso. A duração do trabalho agora é o seu trabalho total dividido pelos executores: ele termina em cerca de 150 s, tanto em uma noite comum quanto quando o arquivo atrasa, cerca de 63% da janela atrasada e um quinto da comum.

Por que 8 nós? Quando o trabalho fica uniforme, os nós voltam a encurtá-lo. Com 6 nós e o mesmo salting, ele termina em cerca de 194 s, passando, mas com só 46 s de sobra na noite atrasada. Por que 16 pedaços? Com salting em 4, a tarefa quente vira 4 pedaços de cerca de 98 s, e com 8 nós o trabalho termina em cerca de 229 s, a poucos segundos do prazo de 240 s. Dezesseis pedaços de cerca de 24 s deixam o trabalho bem distribuído.

Para o desafio de custo, um design de prova fica em 63% do custo da referência, abaixo da meta de 65%. Ele mantém o salting em 16, roda 5 nós e grava os resultados em um Data Warehouse ClickHouse em vez do Snowflake. O que ele abre mão é da margem na noite atrasada.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum vê um trabalho que demora e compra um cluster maior: 10 nós (40 executores), sem salting. Custa cerca de US$ 2.333 por mês (US$ 1.750 pelos nós e cerca de US$ 580 pelo Snowflake, que fica acordado mais tempo enquanto a tarefa longa termina) e passa em "Uma noite comum": o trabalho termina em cerca de 410 s contra 720 s. A maior parte do cluster fica ociosa durante a maior parte desse tempo: todas as tarefas pequenas terminam cedo, e o trabalho espera um único executor.

"O arquivo de liquidação chega quatro horas atrasado, e o horário de corte do banco não muda" a quebra. O trabalho é o mesmo, cerca de 410 s, e o prazo é de 240 s. Falha em todos os seeds como SLO violado.

Mais nós não tocam na causa. O mesmo trabalho sem salting em 8 nós termina em cerca de 416 s, então os dois nós extras pelos quais a primeira tentativa pagou US$ 350 por mês economizaram cerca de 6 s. A tarefa quente tem 391 s qualquer que seja o cluster, e mesmo a sua execução mais sortuda passa muito de 240 s.

## O que o simulador deixa de fora

O tempo é reduzido 30 vezes, como diz o enunciado; o que importa são as proporções entre os tamanhos das tarefas e o prazo. A assimetria do trabalho é fixa: todo teste roda os mesmos dados, então o teste oculto encurta a janela em vez de deixar os dados mais quentes. Aqui o salting é uma configuração; em um join real, ele significa adicionar um salt aleatório às linhas do lojista quente do lado grande, copiar as linhas correspondentes do livro-razão uma vez por valor de salt e combinar os resultados parciais de novo, o que custa shuffle e memória extras que o simulador não cobra. O simulador divide exatamente o 1% maior das tarefas; um trabalho real precisa primeiro encontrar as suas chaves quentes, a partir das estatísticas da tabela ou com execução adaptativa de consultas. O custo mensal supõe que o cluster roda o mês inteiro; um cluster noturno real pode ser desligado durante o dia. Se as conciliações estão certas não é avaliado.

## Coisas para testar

- Coloque o salting da referência em 1 e rode o teste oculto: os mesmos 8 nós terminam em cerca de 416 s.
- Tente salting em 4 e compare o tempo da noite atrasada (cerca de 229 s) com o da referência.
- Dê 12 nós à primeira tentativa e observe quão pouco o tempo da noite comum se move.
