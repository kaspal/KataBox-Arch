# Solução comentada

## Para onde vai a carga

Todos os números estão em tempo simulado: a janela real de 6 horas aqui é de 600 s, 36 vezes mais curta. O trabalho é de 100 tarefas de 300 segundos-executor, 30.000 segundos-executor no total. Com pelo menos 100 executores, todas as tarefas começam de uma vez, e o trabalho dura o mesmo que a sua tarefa mais lenta: 300 s vezes o ruído dessa tarefa (até cerca de 1,5), então cerca de 450 s. Isso deixa cerca de 150 s de folga, meia tarefa.

Uma interrupção custa tempo de duas formas. Primeiro, joga trabalho fora: uma tarefa interrompida aos 240 s e recomeçada do zero termina em 240 + 300 = 540 s no mínimo, e mais tarde com ruído; com checkpoints ela mantém a sua última marca de 10% e refaz só o resto, cerca de 60 a 90 s. Segundo, leva executores embora: depois de perder metade deles, uma tarefa interrompida só pode recomeçar na hora se sobrar um executor livre. Se não sobrar, ela espera outra tarefa terminar (por volta de 300 a 450 s) e depois ainda precisa da sua própria execução. Nenhum checkpoint salva uma tarefa que não consegue começar antes de 400 s e ainda tem 240 s pela frente.

Então um cluster spot precisa das duas coisas: checkpoints, para que uma interrupção tardia custe pouco trabalho, e executores suficientes para que a metade que sobrevive ainda comporte as 100 tarefas, para que uma interrupção cedo não custe espera. A metade de reserva é barata: um nó spot custa US$ 61,25 por mês, 35% de um sob demanda, então 200 executores spot custam menos que 100 sob demanda.

## O design de referência

Um card de Batch Compute Apache Spark no Amazon EMR com 50 instâncias, 4 executores por nó (200 executores), "Parcela spot" em 100% e "Checkpoints" ligado, conectado com Query a um card de Object Storage Amazon S3. Custa cerca de US$ 3.065 por mês: cerca de US$ 3.063 pelos 50 nós spot (US$ 61,25 cada) e US$ 2 pelo Object Storage. Em uma noite tranquila ele fica só cerca de 21% ocupado: metade do cluster é uma reserva para a noite em que a nuvem a toma de volta.

"Uma noite tranquila" termina em cerca de 455 s. "Tomam de volta metade dos executores spot no começo da noite" leva 100 executores aos 60 s, e 50 tarefas em execução param. Os 100 executores que sobram comportam as 50 tarefas que continuaram rodando e as 50 que recomeçam na hora do seu checkpoint, com 80 a 90% do trabalho ainda por fazer; o trabalho termina em cerca de 460 s. "Tomam de volta metade dos executores spot no fim da noite" interrompe 50 tarefas aos 240 s, quando a maioria já passou do checkpoint de 60% a 80%; elas recomeçam em executores livres com um ou dois minutos de trabalho restante, e o trabalho termina em cerca de 420 s (uma tarefa interrompida sorteia o seu ruído de novo, então a tarefa mais lenta da noite pode até terminar antes).

A saída do spot também é honesta, e mais cara: 25 nós sob demanda ("Parcela spot" em 0%, 100 executores, sem checkpoints) não são afetados por nenhum dos dois testes ocultos e passam neles em cerca de 450 s e 420 s, por cerca de US$ 4.377 por mês, 43% a mais que a referência. Meio cluster de nós spot de reserva é um seguro mais barato que um cluster que ninguém pode tomar de volta.

Para o desafio de custo não há meta: a prova mais barata da busca, 40 nós spot com checkpoints, custou 80% da referência (US$ 2.452), o que não fica abaixo da linha de 80%, e passa na interrupção cedo com pouca margem.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum é 28 nós todos em spot ("Parcela spot" em 100%, 112 executores, o suficiente para todas as tarefas começarem de uma vez) sem checkpoints, por cerca de US$ 1.717 por mês. Passa em "Uma noite tranquila" nos mesmos 455 s da referência: em uma noite tranquila, mais nós não ajudam, porque 100 tarefas não conseguem usar mais de 100 executores.

"Tomam de volta metade dos executores spot no fim da noite" a quebra. Aos 240 s, 50 tarefas param, a maioria quase pronta, e recomeçam do zero nos executores livres. Cada uma precisa de mais 300 s inteiros ou mais, e o trabalho termina em cerca de 730 s, contra um prazo de 600 s. Os executores estão lá; o trabalho foi jogado fora.

"Tomam de volta metade dos executores spot no começo da noite" também a quebra. Aos 60 s sobram só 56 executores, e 50 deles ainda rodam as tarefas que não foram interrompidas. Seis tarefas interrompidas recomeçam na hora; as outras 44 esperam até uma tarefa em execução terminar, por volta de 300 s ou mais tarde, e então precisam de uma execução inteira do zero. O trabalho não está pronto quando a execução acaba, aos 700 s.

As duas correções não são intercambiáveis. Os mesmos 28 nós com checkpoints passam na interrupção tardia (cerca de 445 s), mas ainda falham na cedo (cerca de 670 s): as tarefas mantêm o progresso, mas esperam um executor. 50 nós sem checkpoints passam na interrupção cedo (cerca de 500 s), mas falham na tardia (cerca de 695 s): toda tarefa interrompida recomeça na hora, mas do zero. Capacidade interrompível barata precisa das duas coisas: checkpoints para manter o trabalho e executores de reserva para manter o paralelismo.

## O que o simulador deixa de fora

O tempo é reduzido 36 vezes, como diz o enunciado; o que importa são as proporções entre o tempo das tarefas, o momento da interrupção e o prazo. Aqui a capacidade spot custa um valor fixo de 35% do sob demanda; os preços spot reais mudam com a hora, a zona e o tipo de instância, e são os testes que decidem quanta capacidade a nuvem toma de volta e quando. Retomadas reais vêm com um aviso curto, atingem nós inteiros e não uma parcela exata, e muitas vezes trazem nós substitutos depois de um atraso de inicialização; nada disso é simulado. Gravar um checkpoint aqui é de graça; um real custa tempo e armazenamento. O modelo roda apenas como tempo de executor: carregá-lo, a memória por executor e a inferência em GPU não são simulados, e a qualidade das pontuações nem é medida. O custo mensal supõe que o cluster roda o mês inteiro; um cluster noturno real pode ser desligado durante o dia.

## Coisas para testar

- Desligue "Checkpoints" na referência e rode os testes ocultos. Compare a interrupção tardia com 240 s + 300 s.
- Reduza a referência para 28 nós com checkpoints ligados e observe a interrupção cedo: conte os executores que sobram contra as 100 tarefas.
- Suba "Executores por nó" para 8 em 25 nós. Passa, mas custa o mesmo que 50 nós: mais executores por nó são cobrados como uma máquina maior. Em uma m5.xlarge real com 4 vCPUs, dois executores por núcleo também deixariam cada tarefa cerca de duas vezes mais lenta, o que o simulador não modela.
- Coloque "Parcela spot" em 50% na referência: cada teste agora leva um quarto dos executores, e a conta sobe para cerca de US$ 5.908, acima do orçamento.
