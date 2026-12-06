# Assistente de voz

## O produto

Você mantém o assistente de voz dentro de um app de culinária. As pessoas falam com ele de mãos ocupadas: "qual é o próximo passo?", "quanto tempo leva a cebola?". O app mantém uma sessão WebSocket aberta com o seu backend enquanto está na tela. Quando o usuário para de falar, o app envia o trecho de áudio por essa sessão, e o seu backend responde em três etapas: um modelo de fala para texto escreve o que foi dito, um modelo de linguagem escreve uma resposta curta, e um modelo de texto para fala transforma a resposta em áudio, que toca no celular. Em uma conversa, uma pausa de mais de um segundo parece defeito, então o que importa é o tempo entre o fim das palavras do usuário e o primeiro som da resposta.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 20 turnos/s |
| Latência p95 (até o primeiro som da resposta) | 1.200 ms ou menos |
| Sessões conectadas | 95% ou mais, o tempo todo |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 10.000 por mês |

## O tráfego

- **Dispositivos com uma sessão aberta**. 150.000 celulares mantêm uma sessão WebSocket aberta nos seus cartões WebSocket Gateway. Na maior parte do tempo eles ficam em silêncio.
- **Um turno falado** (100% dos turnos). O turno viaja pela sessão até um WebSocket Gateway, que o repassa aos seus App Servers. O App Server chama três cartões de Inferência de modelo em ordem, e segura a vaga até o terceiro responder:
  1. **Fala para texto.** Defina o Tipo de modelo deste cartão como "Embeddings": no simulador, é um modelo que lê toda a entrada e não escreve nada que conte como saída. O tempo dele é o Tempo até o primeiro token mais a entrada dividida pela Velocidade do prompt.
  2. **O modelo de linguagem.** Tipo de modelo "Chat (geração de texto)". Ele lê cerca de 300 tokens (o passo da receita, a conversa até ali e a transcrição; 450 no p95) e escreve uma resposta de cerca de 15 tokens (30 no p95): uma resposta falada é uma frase curta. O tempo dele é o Tempo até o primeiro token, mais o prompt dividido pela Velocidade do prompt, mais a resposta dividida pela Velocidade de saída.
  3. **Texto para fala.** Tipo de modelo "Classificador": no simulador, ele escreve uma unidade de saída, que representa o primeiro pedaço de áudio. O usuário ouve a resposta a partir desse momento. Defina a Velocidade do prompt dele em 50.000 tokens/s, porque ele lê só a resposta, não o prompt inteiro.

O simulador sorteia um tamanho de prompt por turno e o cobra nas três chamadas de modelo; no cartão de fala para texto, ele representa a duração do trecho de áudio.

Você pode hospedar os modelos você mesmo (vLLM em GPU para o modelo de linguagem, NVIDIA Triton para os modelos de fala) ou chamar uma API de modelo hospedada. Mantenha o Tempo até o primeiro token, a Velocidade de saída e a Velocidade do prompt de cada cartão nos valores padrão do cartão, exceto a Velocidade do prompt do cartão de texto para fala acima: eles representam o modelo que você escolhe, não um botão que você pode girar. Em uma GPU própria, um cartão vLLM roda 16 requisições de cada vez por GPU (Slots de lote por GPU), e no simulador cada requisição escreve os tokens mais devagar quanto mais slots estiverem ocupados: à Velocidade de saída × (1 − 0,5 × slots ocupados ÷ todos os slots). Uma API hospedada não tem slots para encher e cobra cada token, e a conta dela permite 4.000 requisições e 400.000 tokens por minuto por cartão, a menos que você aumente os limites.

O app desiste de um turno depois de 5 s (o Timeout padrão do Cliente).

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **Um modelo fica 300 ms mais lento** e **O triplo de turnos por 30 s**. O seu design precisa passar nos três.
