# Roteador de modelos

## O produto

Você mantém o assistente de ajuda de um grande produto de software. Os usuários digitam perguntas, e um modelo de linguagem responde. A maioria das perguntas é fácil ("como redefino a minha senha?", "onde fica o botão de exportar?"), e um modelo pequeno responde bem o suficiente. Cerca de uma em cinco é difícil: um log de erro longo, ou uma pergunta que precisa de vários manuais ao mesmo tempo. Essas precisam de um modelo grande. Hoje toda pergunta vai para o modelo grande, por uma API hospedada, e o financeiro notou a conta.

Um roteador na frente dos seus serviços já rotula cada pergunta como fácil ou difícil e a envia ao serviço certo. Você decide qual modelo cada serviço chama.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 10 perguntas/s |
| Tempo até o primeiro token, p95 | 2,5 s ou menos |
| Latência p95 (a resposta inteira) | 30 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 220.000 por mês |

## O tráfego

- **Fazer uma pergunta fácil** (80%). A requisição pode passar por um API Gateway, chega ao serviço Answers (cards de App Server) e ele chama um card de Model Inference para uma resposta de chat. Uma pergunta fácil envia cerca de 1.200 tokens ao modelo (a pergunta mais artigos de ajuda; 2.400 no p95) e recebe cerca de 100 tokens de volta (220 no p95).
- **Fazer uma pergunta difícil** (20%). O mesmo, mas pelo serviço Research (cards de Microservice). Uma pergunta difícil envia cerca de 3.000 tokens (6.000 no p95) e recebe cerca de 1.200 de volta (2.400 no p95).

Os rótulos do roteador vêm com o tráfego: perguntas fáceis sempre chegam aos cards de App Server, e as difíceis aos cards de Microservice. As suas conexões decidem qual modelo cada um deles chama.

Há dois modelos disponíveis:

- **O modelo grande**: um card de Claude API. É cobrado por token e escreve cerca de 100 tokens por segundo (o padrão do card). O nível da sua conta permite 4.000 requisições e 1.500.000 tokens por minuto, e o provedor não vai aumentá-lo neste trimestre: o simulador os aplica a todo card de Claude API (o Inspector os mostra, somente leitura). Uma chamada além do limite é recusada com um HTTP 429.
- **O modelo pequeno**: um modelo de pesos abertos que você mesmo roda em um card de vLLM on GPU. Cada instância de GPU é cobrada por mês, não importa o que sirva, e trabalha em várias respostas ao mesmo tempo (os seus Slots de lote por GPU). O modelo pequeno é rápido: coloque a sua Velocidade de saída em 150 tokens por segundo.

Uma resposta difícil leva muitos segundos para ser transmitida, então a janela de ajuda (o card de Client) espera até 60 s por ela: coloque o Timeout do Client em 60.000 ms.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **O dobro de perguntas difíceis** e **Uma newsletter traz o triplo de perguntas fáceis**. Uma newsletter real traz a sua onda por horas; o teste dura 3 minutos, tempo suficiente para esgotar a cota de tokens de um minuto. O seu design precisa passar nos três.
