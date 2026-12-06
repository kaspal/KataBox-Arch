# Solução comentada

## Para onde vai a carga

Um trecho tem cerca de 250 + 15 = 265 tokens. Em uma hora normal, 80 trechos por segundo são 4.800 requisições por minuto e cerca de 1,3 milhão de tokens por minuto: 60% do limite de requisições da conta e cerca de 21% do limite de tokens. Às 9h é o triplo: 14.400 requisições por minuto, 180% do limite de requisições, e cerca de 3,8 milhões de tokens por minuto, ainda só cerca de 64% do limite de tokens. Muitas chamadas pequenas atingem o limite de requisições muito antes do limite de tokens.

O pico das 9h não é uma rajada. O bucket do provedor guarda a cota de um minuto, então absorve um pico curto; uma manhã de reuniões o esvazia em cerca de um minuto e continua. E o tráfego é constante o dia todo, todo dia: o formato em que suas próprias GPUs saem mais baratas.

Em uma GPU, um trecho leva 5 ms mais 250 tokens lidos a 5.000 por segundo (cerca de 55 ms) antes da primeira palavra, e então 15 tokens a 80 × (1 − 0,5 × B ÷ 64) por segundo, onde B é o número de slots ocupados: cerca de 0,25 s com um lote leve, cerca de 0,43 s com um cheio. Às 9h, 240 trechos por segundo de cerca de um terço de segundo cada dão cerca de 80 trechos em andamento (lei de Little). Duas GPUs comportam 128.

## O design de referência

O cliente Web envia os trechos a um AWS ALB, que os distribui por um card App Server Go (2 instâncias). Os App Servers chamam um card NVIDIA Triton com as 2 Instâncias padrão (2 GPUs) e Slots de lote por GPU em 64, com Tipo de modelo "Chat (geração de texto)". Ele custa cerca de US$ 1.633 por mês: US$ 1.468 para as 2 GPUs, US$ 140 para os App Servers e US$ 25 para o ALB.

Em uma hora normal as GPUs ficam cerca de 18% ocupadas e o p95 é de cerca de 479 ms. Às 9h elas ficam cerca de 59% ocupadas (cerca de 80 de 128 slots, como estimado) e o p95 é de cerca de 645 ms, um terço do limite, sem erros. Os App Servers ficam cerca de 61% ocupados: cada um segura seu slot durante a chamada inteira, cerca de 80 chamadas ao mesmo tempo de 2 × 64 = 128 slots.

Por que cada propriedade mudou: só o Tipo de modelo, do padrão do card, "Classificador" (um token de saída), para "Chat (geração de texto)", porque o modelo escreve a transcrição token por token. Todo o resto é o padrão do card.

Outros tamanhos:
- **Uma GPU** passa em uma hora normal (p95 de cerca de 540 ms, cerca de 39% ocupada) e falha às 9h: 240 trechos por segundo precisam de cerca de 80 slots dos 64 dela, o lote roda cheio e a fila transborda. Cerca de 87,9% dos trechos falham.
- **Menos slots de lote** cortam a vazão: com 16 slots por GPU, um lote cheio produz cerca de 74 trechos por segundo em duas GPUs, menos que os 80 de uma hora normal, e até a hora normal falha.

O desafio de custo não encontrou nada mais barato que passe: o design são duas GPUs nos valores padrão e uma camada fina de App Servers.

## Por que a primeira tentativa quebra

Uma primeira tentativa comum manda todo trecho para a OpenAI API, com os App Servers em uma Concorrência por instância de 256, porque cada chamada hospedada leva mais de um segundo e o App Server espera por ela (com os 64 padrão, cerca de 84,1% dos trechos falham às 9h só nos App Servers). Ela custa cerca de US$ 140.725 por mês, quase tudo em tokens, e passa em "Uma hora normal" com um p95 de cerca de 1.424 ms.

Às 9h ela envia 14.400 requisições por minuto contra um limite de 8.000. O minuto de cota do bucket acaba cerca de um minuto depois do início do pico, e daí em diante quase metade das chamadas recebe um 429. Cerca de 15,2% dos trechos falham ao longo do teste, contra um limite de 1%. Os tokens não são o problema: ficam abaixo de dois terços do limite deles.

Distribuir as chamadas por um segundo provedor hospedado passa: com a OpenAI API e a Gemini API lado a lado, cada uma vê 7.200 requisições por minuto às 9h, e o teste passa com um p95 de cerca de 1.368 ms. Isso custa cerca de US$ 144.153 por mês, cerca de 88 vezes o design de referência, e toda manhã às 9h roda a 90% dos limites de requisições de dois provedores.

A questão é esta: os limites de um modelo hospedado são contados em requisições além de tokens, e muitas chamadas pequenas atingem primeiro o limite de requisições. Quando o volume é constante e alto, rodar o modelo nas suas próprias GPUs elimina o limite e a conta de tokens; dimensione as GPUs pelas chamadas em andamento no seu pico, trechos por segundo × segundos por trecho, com folga.

## O que o simulador deixa de fora

A qualidade do reconhecimento de fala não é simulada: o modelo aberto, os hospedados, um lote cheio e um vazio dão a mesma transcrição para o simulador. O simulador dá a cada card hospedado os limites inteiros da conta; um provedor real os conta para a conta inteira, então uma segunda chave com o mesmo provedor não ajudaria, como diz o enunciado. O áudio de um trecho é contado como tokens de entrada pelos preços de texto do card, uma simplificação didática. A memória da GPU não é simulada (o limite de 64 trechos por GPU vem do enunciado), a desaceleração do lote é uma linha reta (uma escolha de modelagem), e iniciar servidores de GPU ou carregar o modelo não é simulado. Os preços são os valores didáticos do registro.

## Coisas para testar

- Rode a primeira tentativa às 9h e encontre o segundo em que os 429 começam.
- Dê 1 Instância ao card Triton do design de referência e rode as 9h. Compare os trechos em andamento com os slots.
- Defina Slots de lote por GPU como 16 e rode "Uma hora normal". Por que um lote menor deixa tudo mais lento, e não mais rápido?
