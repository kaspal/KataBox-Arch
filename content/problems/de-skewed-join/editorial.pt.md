# Solução comentada

## Para onde vai a carga

Todos os números estão em tempo simulado: a janela real de 4 horas é de 480 s aqui, 30 vezes mais curta. O trabalho tem 2.700 segundos-executor, então 24 executores conseguiriam fazê-lo em cerca de 2.700 ÷ 24 ≈ 113 s, mais o overhead por tarefa (2.000 tarefas × 0,2 s ÷ 24 ≈ 17 s). Essa é a duração do trabalho só se ele se distribuir por igual, e aqui isso não acontece. O tamanho das tarefas acompanha as vendas dos vendedores (um desbalanceamento Zipf de 1,0 sobre 2.000 vendedores): a loja própria do marketplace tem 2.700 ÷ 8,18 ≈ 330 segundos-executor em uma única tarefa, 12% do trabalho inteiro, e os vendedores seguintes têm 165, 110 e 83 s.

Uma tarefa roda em um executor, então o trabalho não pode terminar antes da sua maior tarefa: cerca de 330 s vezes o ruído dessa tarefa, mais o tempo que ela esperou na fila pelo primeiro executor. Os outros 23 executores terminam todo o resto em cerca de dois minutos e depois ficam ociosos. Em uma noite tranquila, isso normalmente cabe em 480 s, mas com pouca folga (um sorteio lento de até 1,5 vez dá cerca de 495 s sozinho), e a tarefa quente fica exposta durante a maior parte da noite: qualquer interrupção que a pare custa toda a sua duração, ou a maior parte dela, tudo de novo.

"Salting (dividir tarefas quentes)" muda a forma do trabalho. Com salting em 16, cada uma das 20 maiores tarefas (o 1% do topo) é dividida em 16 pedaços iguais: a tarefa da loja vira 16 pedaços de cerca de 21 s, e nenhuma tarefa do trabalho passa de cerca de 21 s. A duração do trabalho agora fica perto do trabalho total dividido pelos executores, e uma interrupção só custa os pedaços que estavam rodando.

## O design de referência

Um cartão de Batch Compute Apache Spark on Amazon EMR com 10 instâncias e 4 executores por nó (40 executores), "Parcela spot" em 100%, "Salting (dividir tarefas quentes)" em 16 e "Checkpoints" ativado, ligado com Query a um cartão de Object Storage Amazon S3 (os pedidos) e com Query a um cartão de Data Warehouse Snowflake (o relatório). Ele custa cerca de US$ 989 por mês: US$ 612 dos 10 nós spot (cerca de US$ 61 cada, menos do que custariam quatro nós sob demanda), US$ 3 do Object Storage e US$ 373 do Snowflake, que só cobra enquanto está acordado para receber as gravações.

"Uma noite normal" termina em cerca de 120 s, com seis minutos de folga. "Todos os executores spot são retirados por duas horas, no início da noite" para todas as tarefas em execução aos 60 s e deixa o cluster vazio até os 300 s; as tarefas com salting são pequenas, então o trabalho continua de onde estava e termina em cerca de 365 s. "Todos os executores spot são retirados por 15 minutos, no fim da noite" chega aos 270 s, muito depois de o trabalho terminar, e não muda nada.

Por que 10 nós e não 6? Depois que o salting deixou o trabalho equilibrado, mais executores o encurtam, sim, e executores spot são baratos. Com 6 nós o design também passa, por cerca de US$ 857, mas termina o teste do início da noite em cerca de 415 s, uma margem estreita para um prazo de 480 s. Os quatro nós spot extras custam US$ 245 por mês (o total sobe só cerca de US$ 132, porque o Snowflake volta a dormir mais cedo) e mantêm o teste do início da noite cerca de dois minutos longe do prazo.

"Checkpoints" fazem pouca diferença na referência aqui (sem eles, ela termina o teste do início da noite em cerca de 380 s): um pedaço parado de 21 s perde no máximo 21 s. São um seguro barato, e são o que um trabalho sem salting mais precisa, como mostra a próxima seção.

Para o desafio de custo, um design de prova fica em 57% do custo da referência, abaixo da meta de 60%. Ele mantém salting e checkpoints em 5 nós spot e grava o relatório em um Data Warehouse ClickHouse em vez do Snowflake, cerca de US$ 250 por mês aqui contra US$ 373. Do que ele abre mão é da margem: termina a interrupção do início da noite em cerca de 450 s.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum vê uma tarefa demorando e recorre às duas correções de sempre: "Execução especulativa" ativada e nós de sobra. Com 6 nós, todos spot, e especulação, ela custa cerca de US$ 1.078 por mês (o Snowflake fica acordado por mais tempo, enquanto a tarefa longa termina) e passa em "Uma noite normal" em cerca de 415 s: só a tarefa quente define o tempo, e o cluster fica cerca de 28% ocupado durante o teste.

"Todos os executores spot são retirados por 15 minutos, no fim da noite" a quebra. Aos 270 s, a tarefa quente está a cerca de dois terços da sua execução, e recomeça do zero quando os executores voltam aos 300 s. Ela precisa de toda a sua execução de novo e termina em cerca de 595 s, contra um prazo de 480 s.

"Todos os executores spot são retirados por duas horas, no início da noite" também a quebra, e aqui os checkpoints não a salvam. Aos 60 s, a tarefa quente fez menos de um quinto do seu trabalho. Quando os executores voltam aos 300 s, ainda faltam cerca de 300 s, então ela termina em cerca de 535 s, não importa o que mais o cluster faça.

Nenhuma das correções de sempre ataca a causa:

- **Especulação** copia uma tarefa que roda muito mais do que a típica, mas a cópia tem os mesmos 330 s de trabalho. Ela só ajuda com um sorteio lento: sem ela, a primeira tentativa termina a noite tranquila em cerca de 435 s em vez de 415 s, e falha nos mesmos testes ocultos.
- **Mais nós** terminam as tarefas pequenas mais cedo, mas não conseguem dividir a grande. Com 12 nós (e checkpoints), a noite tranquila termina em cerca de 405 s, a interrupção do início da noite ainda em cerca de 565 s, e a conta cresce cerca de US$ 336 por mês.
- **Checkpoints** sem salting passam por pouco na interrupção do fim da noite (cerca de 475 s: a tarefa quente mantém a marca de 60%), mas ainda perdem a do início (cerca de 535 s), porque a tarefa tinha pouco progresso para guardar.
- **Abandonar o spot** funciona, a um preço: a primeira tentativa com "Parcela spot" em 0% nunca é interrompida e passa em todos os testes, por cerca de US$ 1.760 por mês, 78% a mais do que a referência. Toda noite ainda espera cerca de 415 s em um executor, e um sorteio lento da tarefa quente pode perder o prazo em uma noite tranquila.

Só o salting elimina a tarefa gigante, e com ela as horas que o trabalho passa esperando em um executor.

## O que o simulador deixa de fora

O tempo está reduzido 30 vezes, como diz o enunciado; o que importa são as proporções entre os tamanhos das tarefas, as interrupções e o prazo. O desbalanceamento do trabalho é fixo: todos os testes rodam os mesmos dados, então os testes variam quando a nuvem retoma capacidade, não o quanto a chave é quente. Salting é uma configuração aqui; em um join real, significa adicionar um salt aleatório à chave quente no lado grande, copiar as linhas correspondentes do lado pequeno uma vez por valor de salt e combinar os resultados parciais de novo, o que custa shuffle e memória extras que o simulador não cobra (o tráfego de shuffle e os despejos de memória não são simulados). O simulador divide exatamente as 1% maiores tarefas; um trabalho real precisa encontrar suas chaves quentes primeiro, pelas estatísticas das tabelas ou com execução adaptativa de consultas. A capacidade spot tem aqui um preço fixo de 35% do sob demanda; os preços spot reais mudam com a hora, a zona e o tipo de instância, e os testes decidem quanta capacidade a nuvem retoma e quando. Retomadas reais vêm com um aviso curto e muitas vezes trazem nós substitutos depois de um atraso de inicialização, e gravar um checkpoint é gratuito aqui. O custo mensal supõe que o cluster roda o mês todo; um cluster noturno real pode ser desligado durante o dia. Se os números do relatório estão certos não é avaliado.

## O que experimentar

- Coloque "Salting (dividir tarefas quentes)" em 1 na referência e rode os testes ocultos: a duração do trabalho salta de cerca de 120 s para a duração da tarefa quente (cerca de 410 s), e a interrupção do início da noite termina em cerca de 570 s.
- Experimente salting em 4 em vez de 16: a tarefa quente vira 4 pedaços de cerca de 80 s. Compare o tempo dela na interrupção do início da noite (cerca de 435 s) com o da referência.
- Dobre a primeira tentativa para 12 nós e compare o tempo da noite tranquila com o de 6 nós: ele quase não se move.
