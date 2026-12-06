# Transcrição de reuniões em tempo real

## O produto

Seu produto de videochamadas mostra legendas ao vivo e guarda a transcrição de cada reunião. Enquanto uma reunião acontece, o app dela envia os últimos 5 segundos de áudio ao seu serviço, e as palavras voltam como legendas. Legendas só são úteis enquanto acompanham quem está falando. Há reuniões o dia todo, todo dia útil, e a maioria começa na hora cheia: às 9h há três vezes mais reuniões ao vivo do que em uma hora normal, durante o primeiro trecho da manhã.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 80 trechos/s (cerca de 400 reuniões ao vivo) |
| Latência p95 (um trecho, do upload até o texto) | 2.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 160.000 por mês |

## O tráfego

- **Transcrever 5 segundos de uma reunião** (100%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles chamam um card Model Inference que transforma o áudio em texto. Um trecho de 5 segundos tem cerca de 250 tokens de áudio de entrada (300 no p95) e cerca de 15 tokens de texto de saída (30 no p95).

## Os modelos que você pode usar

- **Uma API hospedada de fala para texto.** Os cards OpenAI API e Gemini API transcrevem áudio. Sua conta com cada um permite **8.000 requisições por minuto** e **6.000.000 tokens por minuto**, somando todas as suas chaves com aquele provedor. Esses são os limites da sua conta e você não pode aumentá-los (o simulador os aplica a todo card daquele provedor; o Inspector os mostra, somente leitura). Uma chamada acima de um limite é recusada com um 429. Os tokens são cobrados pelos preços do card.
- **Suas próprias GPUs.** Um card Model Inference **NVIDIA Triton** roda um modelo de fala aberto. Defina o Tipo de modelo dele como "Chat (geração de texto)", o modo do card para modelos que escrevem a saída token por token, e mantenha as velocidades: o primeiro token depois de 5 ms mais o áudio lido a 5.000 tokens por segundo, e então 80 tokens por segundo para um trecho sozinho. O Triton faz lotes: uma GPU trabalha em até **Slots de lote por GPU** trechos ao mesmo tempo (64 neste card, o máximo que o modelo comporta na memória), e com um lote cheio cada trecho é escrito na metade da velocidade. Um trecho que encontra todos os slots ocupados espera. As **Instâncias** do card são as GPUs dele, e cada uma custa US$ 734 por mês.

Um App Server segura seu slot durante a chamada inteira ao modelo. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma hora normal**: o tráfego acima, no pico.

Outro teste é oculto, e você vê só o nome dele: **9h: o triplo de reuniões**. Seu design precisa passar nos dois.
