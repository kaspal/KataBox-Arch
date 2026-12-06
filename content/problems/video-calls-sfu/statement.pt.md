# Videochamadas (SFU)

## O produto

Você mantém um serviço de reuniões por vídeo para empresas em dois continentes. A maioria das reuniões são pequenas chamadas em grupo: uma daily, uma revisão de design, uma banca de entrevista, de três a dez pessoas com a câmera ligada. No horário mais movimentado da tarde, cerca de 6.000 pessoas estão em chamadas ao mesmo tempo, em cerca de 1.500 salas.

Uma chamada tem duas partes. A **sinalização** é a parte pequena: entrar em uma sala, silenciar, compartilhar a tela. Ela vai por um WebSocket até um serviço de sinalização, que registra o estado da sala em um banco de dados. A **mídia** é o vídeo em si, que flui entre os participantes por meio de servidores de mídia. As pessoas percebem um atraso de meio segundo em uma conversa; elas saem de uma chamada que congela ou as derruba.

Você roda em duas regiões. O primário do banco de dados está em uma delas, com uma réplica na outra.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Sinalização | 100 requisições/s no pico |
| Latência p95 | 400 ms ou menos, de ponta a ponta para o vídeo |
| Participantes conectados | 98% ou mais em cada segundo |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 3.500 por mês |

## O tráfego

- **Entrar em uma chamada, silenciar ou compartilhar a tela** (100 por segundo). O cliente envia isso por um WebSocket (uma conexão `ws`) para um load balancer, que repassa aos seus App Servers de sinalização. Eles escrevem o estado da sala no banco de dados. Há cerca de 1.500 salas ativas.
- **Participantes enviando e recebendo vídeo** (6.000 pessoas em chamadas). Cada participante segura um stream em um servidor de mídia que o cliente alcança diretamente. Os participantes se distribuem pelos servidores de mídia que conseguem alcançar, conforme o espaço que cada servidor tem. Um participante que não consegue um stream conta como não conectado, e tenta de novo um segundo depois. Se um servidor de mídia morre, os participantes dele se reconectam aos outros que têm espaço. Cada participante recebe cerca de uma atualização de vídeo por segundo, e o atraso dela é medido de ponta a ponta.

Um cartão Servidor de mídia funciona em um de dois modos:
- **SFU** (selective forwarding unit): ele encaminha o vídeo de cada participante para os outros sem recodificá-lo. De ponta a ponta leva cerca de 0,2 s.
- **Transcodificar**: ele decodifica o vídeo e o codifica de novo, como faz um MCU quando mistura uma chamada em uma única imagem, ou um codificador ao vivo. No simulador isso custa três segmentos mais 1 s de atraso: cerca de 7 s com os segmentos padrão de 2 s.

Mantenha **Streams por instância** no padrão da variante: é quantos participantes um servidor daquele produto carrega. Uma instância SFU (LiveKit, mediasoup) carrega 500 por US$ 70 por mês. Uma instância de transcodificação (Wowza a US$ 250 por mês, AWS Elemental MediaLive a US$ 2.190) carrega 8.

Não há serviços externos neste problema.

## Os testes

Dois testes são visíveis. Você pode executá-los quantas vezes quiser:

- **Uma tarde de trabalho normal**: o tráfego descrito acima, no pico.
- **Um cartão de servidor de mídia reinicia durante um deploy**: o primeiro cartão Servidor de mídia do design morre aos 20 s e volta 30 s depois.

Há mais dois testes ocultos, dos quais você vê só o nome: **A região do banco de dados de chamadas apaga** e **A outra região apaga**. Em cada um deles, são permitidos até 10% de erros, e disponibilidade de até 92%, enquanto o design percebe a região perdida. O seu design precisa passar nos quatro.
