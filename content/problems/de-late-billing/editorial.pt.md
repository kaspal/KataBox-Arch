# Solução comentada

## Para onde vai a carga

Todos os números estão em tempo simulado: 1 s representa 2 minutos reais, então uma janela de uma hora são 30 s.

Em um dia normal nada se atrasa. Os eventos de uso chegam ao Stream cerca de 0,1 s depois da chamada, e uma janela espera o watermark (os 5 s padrão, 10 minutos reais) antes de fechar. Um evento do início de uma hora espera o resto da hora mais o watermark pela sua linha de fatura, então o p95 é de cerca de 33 s, contra uma meta de 50 s. Menos de 0,02% dos eventos se atrasam, mesmo sem nenhum atraso permitido.

O teste oculto é sobre o pipeline, não sobre o tráfego. Aos 25 s, cinco minutos antes do fim da primeira hora, um nó do Flink falha, e o job volta aos 55 s, uma hora depois. Os eventos continuam chegando e esperam no Stream: 2.000 por segundo durante 30 s, cerca de 60.000, nenhum perdido. Mas a janela da primeira hora fecha aos 35 s, enquanto o job está parado. Quando o job volta, todo evento dessa hora que ainda está no Stream chega a uma janela que já fechou.

O que acontece com eles é o Atraso permitido. Com 0, eles ficam atrasados, deixados fora da fatura: chamadas que a empresa serviu e nunca cobra.

## O design de referência

Um AWS ALB manda o tráfego para 2 App Servers Go (o serviço de medição), que publicam em um Stream Apache Kafka com 8 Partições. Um Stream Processor Apache Flink com as 2 instâncias padrão e 4 slots cada (8 slots, um por partição) o consome, com Janela Tumbling, Duração da janela 30 s (uma hora), o Atraso do watermark padrão de 5 s e **um Atraso permitido de 60 s (duas horas reais)**. Ele está ligado a um SQL Database PostgreSQL para as linhas de fatura. Custa cerca de US$ 718 por mês: US$ 260 pelo PostgreSQL, US$ 153 pelo Kafka, US$ 140 pelos App Servers, US$ 140 pelo Flink e US$ 25 pelo ALB.

Em um dia normal, o processador fica cerca de 31% ocupado e o tempo p95 até uma linha de fatura é de cerca de 33 s, sem eventos atrasados. O atraso permitido não muda nada em um dia normal: nenhuma janela espera por ele, e nenhuma linha de fatura sai mais tarde.

Quando o nó falha, a fila acumulada espera no Stream, e quando o job volta o processador a percorre. A janela da primeira hora está fechada, mas ainda aceita atualizações por 60 s depois de fechar, até os 95 s: cada um dos eventos dela atualiza a sua linha de fatura conforme chega. Nada se atrasa, e o p95 fica em cerca de 33 s.

Qual deve ser a duração do atraso permitido? Longa o suficiente para a queda mais longa que você planeja, mais a recuperação. Aqui 20 s (40 minutos reais) não bastam: o teste ainda falha por eventos atrasados. 30 s passam. A referência usa 60 s, para que um reinício mais lento ou uma recuperação mais longa ainda caiba dentro dele.

8 Partições em vez das 6 padrão dão a cada um dos 8 slots do processador a sua própria partição, então todos eles trabalham na fila acumulada depois do reinício.

Para o desafio de custo, um design de prova fica em 44% do custo da referência, abaixo da meta de 50%. Ele mantém as mesmas configurações de janela e as 8 Partições, roda 1 App Server e 1 instância do Flink, e deixa de fora o Load Balancer e o SQL Database, no qual o simulador não escreve. Um pipeline real ainda precisa de um lugar para pôr as linhas de fatura.

## Por que a primeira tentativa quebra

A primeira tentativa é o mesmo design com o Atraso permitido padrão de 0. Custa os mesmos US$ 718 e passa em "Um dia normal": o mesmo p95 de 33 s, e menos de 0,02% de eventos atrasados. Em um dia normal, nada a distingue da referência.

"Um nó do processador falha e o job de faturamento volta uma hora depois" a quebra. Todo evento da primeira hora que ainda está no Stream quando a janela dele fecha é retirado da fatura quando o job volta: cerca de 10,4% dos eventos com janela do teste ficam atrasados, contra um limite de 0,1%. Nada se perde e nada falha; a fatura simplesmente fica menor, e o teste falha como SLO violado.

A correção tentadora é o watermark: esperar mais antes de fechar cada hora. Aqui isso não funciona. Um Atraso do watermark de 20 s (40 minutos reais) já põe o p95 do dia normal em cerca de 48 s, perto da meta de 50 s, e ainda perde eventos na queda. Com 24 s, o próprio dia normal falha, em cerca de 52 s. Cobrir uma queda de uma hora com o watermark atrasaria a linha de fatura de todo cliente em uma hora, toda hora, para se proteger de uma falha que acontece algumas vezes por ano. O atraso permitido não custa nada até ser necessário, e então só os eventos que precisam dele esperam.

## O que o simulador deixa de fora

O tempo é reduzido 120 vezes, como diz o enunciado; o que importa são as proporções entre a janela, a queda e o atraso. As escritas do processador no banco de dados de faturas não são enviadas; a atualização de um evento atrasado na sua linha de fatura não é cobrada nem cronometrada. Manter uma janela aberta durante o atraso permitido custa estado em um processador real (aqui o estado não cresce com ele), e um processo de faturamento real também tem um fechamento definitivo depois do qual as correções viram notas de crédito. Reprocessar eventos depois de um reinício pode contá-los duas vezes, a menos que as escritas das faturas sejam idempotentes; duplicatas não são avaliadas neste problema. Se os totais estão certos também não é avaliado: só os eventos atrasados são contados.

## Coisas para experimentar

- Defina o Atraso permitido da referência como 20 s e execute o teste oculto, depois 30 s.
- Na primeira tentativa, aumente o Atraso do watermark para 20 s e depois 24 s, e observe o p95 do dia normal.
- Mova a queda mentalmente: se o nó falhasse no início de uma hora em vez de perto do fim, qual janela estaria em risco?
