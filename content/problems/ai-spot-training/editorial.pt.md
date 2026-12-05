# Solução comentada

## Para onde vão o tempo e o dinheiro

Aqui o tempo é reduzido: um segundo simulado representa 30 segundos reais, uma execução de cerca de 500 s representa cerca de 4 horas-GPU, e o prazo de 1.300 s uma noite de 11 horas.

Comece pelo prazo. Uma execução leva cerca de 500 s, e a mais lenta de 60 leva quase 900 s. Duas execuções seguidas em uma GPU levam 1.000 s no melhor caso e muitas vezes mais de 1.300 s, então na prática toda execução precisa da sua própria GPU desde o início: 60 GPUs, uma onda, pronto em cerca de 900 s.

Depois o dinheiro. 60 GPUs sob demanda custam US$ 61.740 por mês, muito acima do orçamento de US$ 38.000. Menos GPUs sob demanda significam duas ondas, e até 38 GPUs (US$ 39.102, ainda acima do orçamento) terminaram em cerca de 1.170 s em um teste e perderam os 1.300 s em outro: a segunda onda depende de quão lenta foi a primeira. Só sob demanda não cabe. GPUs spot custam 35% do preço, então a pergunta é quanto do cluster colocar em spot, e o que mantém o prazo quando GPUs spot são tomadas de volta.

Os testes ocultos respondem isso por dois lados. "Tomam de volta metade das GPUs spot no começo da noite" leva metade delas no segundo 300, quando as execuções estão cerca de 60% prontas, e não as devolve. "As GPUs spot acabam pelo resto da noite" leva todas as GPUs spot no segundo 450, quando a maioria das execuções está cerca de 90% pronta.

## O design de referência

Um card de SageMaker Training com 60 instâncias, "Parcela spot" em 75% e "Checkpoints" ligado, conectado a um bucket Amazon S3: 15 GPUs sob demanda e 45 GPUs spot. Custa cerca de US$ 31.642 por mês: cerca de US$ 15.435 pelas GPUs sob demanda e US$ 16.200 pelas spot, 83% do orçamento.

Em uma noite tranquila, as 60 execuções começam de uma vez e o trabalho termina em cerca de 892 s.

Quando metade das GPUs spot é tomada de volta no segundo 300, umas 22 execuções perdem a sua GPU. Com checkpoints, cada uma mantém o progresso até os seus últimos 10% salvos, então precisa só de cerca de mais 200 s. As execuções esperam as primeiras GPUs ficarem livres e terminam nelas. O trabalho termina em cerca de 942 s.

Quando todas as GPUs spot vão embora no segundo 450, 45 execuções param em cerca de 90% e retomam do seu último checkpoint. Só sobram as 15 GPUs sob demanda. Cada uma primeiro termina a sua própria execução, depois pega o trecho final das execuções interrompidas, umas três cada, cerca de 50 a 100 s cada uma. O trabalho termina em cerca de 850 s.

Em 20 seeds, os términos mais lentos foram 928 s, 963 s e 977 s: no pior caso, cerca de 75% do prazo.

Cada mudança em relação ao padrão tem um motivo:
- **60 instâncias**: uma GPU por execução, então nada espera uma segunda onda em uma noite tranquila.
- **"Checkpoints" ligado**: sem eles, spot só é seguro se nada nunca for tomado de volta. Aqui não custa nada.
- **"Parcela spot" 75%**: tanto spot quanto a pior noite permite. As GPUs sob demanda são o piso que continua trabalhando quando o spot acaba, e 15 delas conseguem terminar os últimos 10% a 20% das 45 execuções interrompidas a tempo. Com "Parcela spot" em 90% (6 GPUs sob demanda), o mesmo teste terminou em cerca de 1.202 s no seu primeiro seed, perto demais do prazo para confiar.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum coloca tudo em spot para economizar: as mesmas 60 instâncias com "Parcela spot" em 100% e sem checkpoints. Custa cerca de US$ 21.610 e passa em "Uma noite tranquila" em cerca de 892 s.

Quando as GPUs spot acabam no segundo 450, toda execução que não terminou para, e não sobra nenhuma GPU para rodá-la: o trabalho nunca termina. Checkpoints sozinhos não resolvem: com "Checkpoints" ligado e ainda 100% spot, as execuções mantêm o progresso, mas continuam sem onde retomar, e o trabalho também nunca termina. Nem 120 GPUs spot ajudam: uma execução leva mais que os 450 s antes de o spot acabar.

Quando metade das GPUs spot é tomada de volta, as 30 execuções interrompidas da primeira tentativa recomeçam do zero depois que as outras terminam: cerca de 1.230 s no primeiro seed, e acima do prazo em 8 de 20 seeds.

Pelo caminho inverso, GPUs sob demanda sem checkpoints: metade sob demanda e metade spot passa nos dois testes ocultos (o teste de spot esgotado termina em cerca de 1.089 s), mas custa US$ 41.670, acima do orçamento. Os checkpoints é que permitem reduzir a parcela sob demanda a um quarto.

A questão é esta: capacidade spot é trabalho barato que pode parar a qualquer momento. Checkpoints fazem uma parada custar minutos em vez da execução inteira, e um piso sob demanda garante que algo continue rodando quando o spot some. Dimensione o piso para o trabalho que sobra quando o spot desaparece, não para o trabalho inteiro, e coloque todo o resto em spot.

## Prós e contras

- **Onde a parada cai decide o piso.** O spot acabar quando as execuções estão 90% prontas deixa pouco trabalho por execução para as GPUs sob demanda. Se acabasse no começo da noite, o piso teria que fazer quase tudo, e o design mais barato seria muito diferente. Veja como a sua capacidade spot realmente se comportou antes de dimensionar o piso.
- **Custo do checkpoint.** Um checkpoint real grava o estado do modelo no armazenamento e pausa o treino por um momento; fazer checkpoint a cada 10% é barato para uma execução de 4 horas. O simulador não cobra por isso.
- **Mais spot do que execuções** não ajuda: uma execução usa uma GPU, então GPUs sobrando só importam depois de uma retomada, e só se não forem spot.

## O que o simulador deixa de fora

O simulador cobra cada GPU por mês, como se o cluster ficasse reservado para você, enquanto o SageMaker Training real cobra por segundo de cada execução; o preço spot de 35% vale de qualquer forma, então a comparação entre designs se mantém. Uma retomada spot aqui não dá aviso de dois minutos, e um checkpoint é salvo a cada 10% de uma execução sem custo. Quando GPUs spot voltam, clusters reais podem ter que esperar para consegui-las; aqui uma parcela retomada simplesmente some até o caos do teste acabar. Treino em mais de uma GPU por execução, carregamento de dados e memória de GPU não são simulados.

As execuções de treino são marcadas como trabalho de GPU, então um cluster Spark mais barato de executores de CPU leva 30 vezes mais por execução (uma escolha de modelagem) e perde o prazo: mantenha o SageMaker Training. Uma execução de treino como esta precisa de uma GPU, então o enunciado pede que você mantenha o SageMaker Training.

## Coisas para testar

- Desligue "Checkpoints" na referência e rode os dois testes ocultos. Compare o fim do trabalho com o prazo de 1.300 s.
- Coloque "Parcela spot" em 100% com checkpoints ligados e rode "As GPUs spot acabam pelo resto da noite". Observe as execuções que não têm onde retomar.
- Coloque "Parcela spot" em 90% e rode o mesmo teste. Veja quão perto do prazo o trabalho chega.
