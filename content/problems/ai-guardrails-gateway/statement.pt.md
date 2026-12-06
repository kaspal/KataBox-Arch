# Gateway de guardrails e mascaramento de dados pessoais

## O produto

Sua empresa opera um assistente para clientes no app móvel. Antes de a mensagem de um usuário chegar ao modelo de linguagem, seu serviço Assistant a envia a um classificador de segurança que você mesmo hospeda no NVIDIA Triton. O classificador marca mensagens inseguras e encontra dados pessoais (números de cartão, endereços, telefones) para que o serviço possa mascará-los antes de o texto sair para a Claude API. A regra do jurídico é rígida: uma mensagem que não foi verificada nunca chega ao modelo. Se a verificação não puder ser feita, a mensagem é recusada e o usuário é convidado a tentar de novo.

O mesmo serviço Assistant também atende o resto da API do app, principalmente usuários abrindo suas conversas anteriores, que são lidas de um banco de dados e nunca tocam um modelo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 | 500 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 200.000 por mês |

## O tráfego

- **Enviar uma mensagem ao assistente** (4%). A requisição pode passar por um gateway de API, chega aos seus App Servers, e o App Server chama o classificador (um cartão Model Inference com Tipo de modelo Classificador), depois o modelo de chat. As duas chamadas são obrigatórias. Uma mensagem leva cerca de 400 tokens (900 no p95: as instruções, os turnos recentes e a mensagem nova), e a resposta tem cerca de 50 tokens (100 no p95). No Triton uma verificação leva cerca de um décimo de segundo; a Claude API leva cerca de 1,7 s para uma resposta típica.
- **Abrir uma conversa anterior** (96%). A requisição pode passar pelo gateway de API, chega aos seus App Servers, e o App Server lê a conversa do banco de dados de conversas. Há cerca de 2.000.000 de conversas, algumas abertas com muito mais frequência que outras (uma popularidade Zipf de 0,8).

Um App Server mantém seu slot ocupado enquanto as chamadas dele durarem. Sua conta permite à Claude API 4.000 requisições por minuto e 2.000.000 de tokens por minuto (o simulador os aplica a todo cartão Claude API, e o Inspector os mostra, somente leitura). O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **O classificador de segurança fica lentíssimo**. Ele permite 3% de erros e 97% de disponibilidade, porque uma mensagem que não pode ser verificada deve ser recusada. Seu design precisa passar nos dois.
