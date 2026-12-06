# Cotas de uso e cobrança

## O produto

Sua empresa vende um assistente de escrita como API. Vinte clientes empresariais a chamam dos próprios apps, cada um com sua própria chave de API. Por trás, toda chamada vai para uma única conta da empresa na Claude API, que permite 4.000 requisições e 1.000.000 de tokens por minuto. Quando a conta passa disso, o provedor recusa chamadas com um HTTP 429, seja qual for o cliente que gastou os tokens.

O plano de cada cliente inclui até 60.000 tokens por minuto, e no fim do mês cada cliente paga pelos tokens que usou. As faturas são geradas a partir de um data warehouse de cobrança: toda chamada respondida precisa deixar ali um registro de uso (cliente, tokens de prompt, tokens de resposta). Um registro que nunca chega é uma chamada que você pagou ao provedor e não pode cobrar.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 10 requisições/s |
| p95 do tempo até o primeiro token | 2.500 ms ou menos |
| p95 da chamada até o uso registrado (resposta, depois a escrita no warehouse) | 15.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Registros de uso perdidos | nenhum |
| Orçamento | US$ 130.000 por mês |

## O tráfego

- **A chamada de API de um cliente** (95%). Dezenove clientes, cada um com sua própria chave de API, dividem esse tráfego por igual.
- **Chamadas do cliente cujo agente sai de controle** (5%). O vigésimo cliente, com uma chave de API. Em um dia normal ele envia tanto quanto qualquer outro cliente.

Uma chamada típica envia cerca de 700 tokens de prompt (1.800 no p95) e recebe cerca de 150 tokens de volta (400 no p95). Cada chamada passa pelo API Gateway (e por qualquer Rate Limiter que você coloque no caminho), depois um App Server chama o cartão Model Inference, responde ao cliente e publica o registro de uso da chamada em um broker. Um Worker pega o registro do broker e o grava no warehouse. O tempo medido vai da chamada até o registro de uso ser gravado. Uma resposta longa leva vários segundos, então os apps dos clientes (o cartão Client) esperam até 30 s por ela: defina o Timeout do Client em 30.000 ms. Uma resposta longa leva vários segundos, então os apps dos clientes (o cartão Client) esperam até 30 s por ela: defina o Timeout do Client em 30.000 ms.

O "Limite de requisições por minuto" e o "Limite de tokens por minuto" do cartão Model Inference são os limites da sua conta, 4.000 e 1.000.000: o simulador os aplica a todo cartão Claude API (o Inspector os mostra, somente leitura).

Um Rate Limiter mantém um token bucket para cada chave de API. A Contagem dele diz o que o bucket conta: Requisições, ou Tokens (prompt + resposta). Com Tokens, cada chamada tira do bucket seus tokens de prompt e de resposta, o Limite é de tokens por segundo por chave, e a Rajada é quantos tokens uma chave pode gastar de uma vez. Uma chamada recusada recebe um 429 ("acima da cota do seu plano"). Para os dezenove clientes comuns isso é um erro; para o cliente cujo agente sai de controle, uma recusa é o que o plano dele diz que deve acontecer, então conta como sucesso.

Quando um broker não consegue repassar um registro, uma Queue o tenta de novo até o seu "Máximo de novas tentativas" e depois o descarta (ou o move para uma Dead-Letter Queue, onde ninguém o cobra também); um Stream mantém o registro no seu log e tenta de novo até conseguir.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **O agente de um cliente chama a API em loop** e **O warehouse de cobrança fica inacessível por 30 s**. Seu design precisa passar nos três.
