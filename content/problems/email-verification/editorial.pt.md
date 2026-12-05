# Solução comentada

## Para onde vai a carga

A 100 requisições por segundo, 60 são cadastros e 40 são cliques em um link. Cada cadastro termina em uma chamada ao provedor de e-mail, então em um dia normal o provedor vê 60 chamadas por segundo, bem abaixo do seu limite de 100. O armazenamento de dados e os App Servers têm pouco a fazer.

O teste oculto muda um número. A partir dos 20 segundos, por 60 segundos, chega o dobro do tráfego: 120 cadastros por segundo. São 20 por segundo a mais do que o provedor aceita, cerca de 1.200 e-mails ao longo do minuto, e nenhuma quantidade de servidores do seu lado muda o limite do provedor. A única questão é o que acontece com esses 1.200 e-mails: eles falham, ou esperam?

## O design de referência

Um Client passa por um AWS ALB até 2 App Servers Go, que gravam a conta e seu token no PostgreSQL. Para um cadastro, o App Server então publica o e-mail em uma fila RabbitMQ e responde. 2 instâncias de Celery Mailer com concorrência de 16 (32 slots) consomem a fila e chamam o provedor. Isso custa cerca de US$ 635 por mês: PostgreSQL US$ 260, os App Servers US$ 140, os Mailers US$ 140, RabbitMQ US$ 70 e o ALB US$ 25.

Os slots dos Mailers são o acelerador. Uma mensagem segura um slot durante o próprio trabalho (cerca de 100 ms) e a resposta do provedor (200 ms na mediana, mais a cauda lenta). Em um dia normal os Mailers enviam 60 por segundo e ficam cerca de 71% ocupados, o que coloca uma mensagem em cerca de 0,38 s, então 32 slots enviam no máximo cerca de 84 por segundo. Isso está acima dos 60 por segundo de um dia normal e abaixo dos 100 do provedor. A concorrência foi aumentada de 8 para 16 exatamente para isso: 2 × 8 = 16 slots enviariam cerca de 42 por segundo, menos que um dia normal.

Em um dia normal o p95, do cadastro até o provedor aceitar o e-mail, é de cerca de 671 ms, sem erros.

"Dia de lançamento: o dobro de cadastros por um minuto" roda 180 segundos e permite um p95 de 60 segundos. Os próprios cadastros nunca esperam pelo provedor: o App Server responde assim que o e-mail está na fila. Durante o pico os Mailers ficam cerca de 92% ocupados e enviam tão rápido quanto seus slots permitem, abaixo do limite, então o provedor quase não recusa nada. O resto do pico espera na fila e sai depois dele. O p95 é de cerca de 20,2 s, sem erros e sem e-mails perdidos.

Para o desafio de custo, um design de prova fica em US$ 495, 78% do custo da referência, abaixo da meta de 80%. Ele mantém a mesma forma com uma instância de App Server e uma instância de Mailer com concorrência de 32: os mesmos 32 slots em uma máquina, sem instância sobressalente se ela falhar.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum usa a mesma borda, 2 App Servers Go e PostgreSQL, e faz o App Server chamar o provedor de e-mail sozinho, em linha, sem fila. Custa cerca de US$ 425 e passa em "Um dia normal" com um p95 de cerca de 529 ms, mais rápido que a referência porque não há o salto da fila.

No dia de lançamento ela falha. 120 cadastros por segundo encontram um limite de 100, e toda chamada acima do limite é recusada na hora. Sem fila, um e-mail recusado faz a requisição falhar, então o cadastro falha: 4,1% de todas as requisições da execução terminam em erro, contra um limite de 1%. São cerca de 970 pessoas que tentaram se cadastrar no dia de lançamento e receberam uma página de erro.

Uma segunda tentativa adiciona a fila mas dá mais slots aos Mailers, para esvaziá-la mais rápido: 2 instâncias com concorrência de 32 (64 slots). Agora eles tentam enviar bem mais de 100 por segundo durante o pico. O provedor recusa as chamadas extras, a fila tenta cada uma de novo depois de 1, 2 e 4 segundos, e os Mailers, ainda rápidos demais, continuam batendo no limite. Depois da terceira nova tentativa uma mensagem é abandonada: 247 e-mails de verificação se perdem, e o teste reprova. Com 128 slots, 691 se perdem.

A questão é esta: um limite de taxa que você não controla é uma capacidade dentro da qual você precisa planejar. Coloque uma fila na frente dele para que um pico espere em vez de falhar, e dimensione os remetentes para que não consigam ir mais rápido que o limite.

## O que o simulador deixa de fora

O limite do provedor aqui é um bucket simples por segundo; provedores reais também têm cotas diárias e regras de aquecimento para remetentes novos. Bounces, filtragem de spam e entregabilidade não são simulados. Não há botão de "reenviar o e-mail", e os links de verificação não expiram. A fila faz novas tentativas com esperas fixas (1, 2 e 4 segundos); um remetente real também leria o cabeçalho "retry after" do provedor.

## Coisas para testar

- Defina os Mailers com concorrência de 32 na referência (64 slots) e rode o teste de lançamento. Conte os e-mails perdidos.
- Defina o Máximo de novas tentativas da fila como 10 com esses 64 slots. As novas tentativas salvam todos os e-mails, e o que acontece com o p95?
- Volte os Mailers para concorrência de 8 (16 slots) e rode "Um dia normal". Observe a fila crescer.
