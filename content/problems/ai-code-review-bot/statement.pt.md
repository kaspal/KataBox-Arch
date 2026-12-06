# Bot de revisão de código em pull requests

## O produto

Você opera um bot de revisão de código usado por milhares de times de software. Quando alguém abre ou atualiza uma pull request, o serviço Git envia um webhook para o seu serviço. O bot lê o diff com os arquivos ao redor, pede a um modelo de linguagem hospedado uma revisão curta e publica os comentários de volta na pull request pela API do serviço Git. O serviço Git espera até 10 segundos pela resposta do seu serviço ao webhook. Se não recebe resposta a tempo, marca a entrega como falha e não a envia de novo, e aquela pull request nunca recebe revisão.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 3 webhooks/s |
| Latência p95 até concluir | 30 s ou menos (revisão publicada) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Mensagens perdidas | Nenhuma |
| Mensagens na fila de mensagens mortas | Nenhuma |
| Orçamento | US$ 110.000 por mês |

## O tráfego

Há um tipo de requisição.

- **Revisar uma pull request** (100%). O webhook pode passar por um Load Balancer e chega aos seus App Servers. Depois, a revisão precisa de uma chamada a um cartão Model Inference com Tipo de modelo em Chat e de uma chamada à API do serviço Git (`git-host`, cerca de 300 ms, até 1,5 s) para publicar os comentários. O App Server pode fazer essas chamadas ele mesmo, ou publicar o webhook em um broker para que um Worker as faça.

A latência é medida até a conclusão: do momento em que o webhook chega até os comentários serem publicados. O serviço Git é o seu cartão Client: defina o Timeout dele em 10.000 ms. Essa é a configuração do serviço Git, não a sua.

O prompt é longo: o diff mais o código ao redor dá cerca de 4.000 tokens em média, 9.000 no p95. A revisão é curta, cerca de 80 tokens (160 no p95). Em um dia normal o modelo responde em cerca de 3 s, e uma pull request grande pode levar o dobro.

O modelo é o flavour Claude API. Os limites da sua conta são **2.000 requisições por minuto** e **1.200.000 tokens por minuto**. Eles não são uma escolha de design: o simulador os aplica a todo cartão Claude API (o Inspector os mostra, somente leitura). Uma chamada acima de um limite é recusada com um erro de limite de taxa (um HTTP 429). Use o Modo da API Tempo real. Os tokens são a maior parte da conta.

Uma revisão que acaba em uma Dead-Letter Queue fica guardada, mas ninguém a vê, então o avaliador a conta: nenhuma é permitida.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **O provedor corta seu limite de tokens** e **A API do modelo fica lenta**. Seu design precisa passar nos três.
