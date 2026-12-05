# Solução comentada

## Para onde vai a carga

Com 300 uploads/s de 2 MB cada, cerca de 600 MB/s de originais entram no S3. Guardá-los é barato para a Upload API; o custo real é o redimensionamento. Cada job segura uma vaga de Worker por cerca de 200 ms de decodificação e redimensionamento, mais cerca de 50 ms para escrever as miniaturas no S3. 300 jobs por segundo × 0,25 s ≈ 75 vagas ocupadas o tempo todo no pico.

Com uma fila no meio, a Upload API responde rápido e os jobs esperam a vez. A fila só ajuda se os Workers tiverem folga sobre essas 75 vagas, e se perder alguns deles não parar o trabalho.

## O design de referência

Um Load Balancer (AWS ALB) envia os uploads para a Upload API, 2 instâncias Go. Ela escreve o original no S3 e publica um job em uma Queue SQS, deixada nos padrões. Dois cartões Worker Celery consomem essa fila: Thumbnailers A e Thumbnailers B, com 12 instâncias cada na concorrência padrão de 8, então 96 vagas por cartão e 192 no total. Isso custa cerca de US$ 10.717 por mês, requisições do S3 e do SQS incluídas, a maior parte as escritas no S3 a US$ 5 por milhão, com p95 perto de 0,7 s em um dia normal. Uma miniatura é um objeto próprio, então as escritas dela não podem ser agrupadas; é em arquivos de muitos registros pequenos, como logs, que "Resultados por escrita (lote)" reduz a conta de PUTs.

"Uma avalanche de uploads" envia 3 vezes o tráfego por 10 segundos, começando aos 20 segundos, e permite um p95 de 20 s. 900 jobs por segundo precisam de cerca de 225 vagas, um pouco mais que as 192 que existem, então uma fila acumulada curta se forma e se esvazia alguns segundos depois da avalanche. O p95 é de cerca de 4 s.

"Um worker cai" derruba o primeiro cartão Worker, Thumbnailers A, aos 20 segundos por 30 segundos, em uma execução de 120 segundos. Ele permite um p95 de 20 s e nenhuma mensagem perdida. As 96 vagas de Thumbnailers B acompanham 300 jobs por segundo sozinhas. Os jobs que A segurava quando morreu não se perdem: o SQS empresta cada mensagem a um Worker e, quando o timeout de visibilidade de 30 segundos acaba sem resposta, a mensagem volta para a fila para B pegar. O p95 continua perto de 0,7 s.

## Por que a primeira tentativa falha

Uma primeira tentativa comum é um único cartão Worker, Thumbnailers, com 16 instâncias: 128 vagas, mais que as 75 de que o pico precisa, por cerca de US$ 10.157 por mês. Ela passa em "Um dia normal", e na avalanche também, com p95 de cerca de 11 s, ainda abaixo do limite.

A queda é onde ela falha. Esse único cartão é o primeiro cartão Worker, então o caos derruba toda a geração de miniaturas por 30 segundos. Nenhuma mensagem se perde, porque o empréstimo traz cada job de volta, mas cerca de 9.000 jobs se acumulam na fila. Quando o cartão volta, ele tem só cerca de 50 vagas de sobra acima da carga que chega para resolvê-los, o que leva bem mais de meio minuto. O p95 chega a cerca de 28 s, além do limite de 20 s.

A lição: os empréstimos fazem uma queda custar tempo em vez de dados. Divida os Workers para que uma queda não pare o trabalho, e dê a cada parte folga suficiente para carregar a carga sozinha.

## Coisas para testar

- Apague Thumbnailers B e execute "Um worker cai". Depois coloque-o de volta com 6 instâncias e veja se meio cartão basta.
- Reduza o timeout de visibilidade da fila para 10 s e execute o teste de queda. Os jobs inacabados de A voltam para B mais cedo; na primeira tentativa muda pouco, porque não sobra nenhum Worker para pegá-los.
- Reduza os dois cartões para 8 instâncias e veja o p95 durante "Uma avalanche de uploads".
