# Chatbot de suporte

## O produto

Você tem uma loja online e vai adicionar um chatbot de suporte à página de ajuda dela. Um cliente digita uma pergunta; o seu backend a envia, com os artigos de ajuda da loja como contexto, para um modelo de linguagem hospedado, e a resposta volta para a janela do chat palavra por palavra. Você não executa o modelo: você paga a um provedor de modelos por token, por meio de uma chave de API, e o provedor limita quanto cada chave pode enviar por minuto. Os clientes julgam o bot antes de tudo pela rapidez com que as primeiras palavras aparecem, e perdem a paciência com uma mensagem de erro muito mais rápido do que com uma resposta lenta. O marketing está planejando um lançamento que vai trazer várias vezes o tráfego normal, e os provedores de modelos também têm dias ruins.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 5 mensagens/s |
| Tempo até o primeiro token, p95 | 2 s ou menos |
| Latência p95 (a resposta inteira) | 12 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 100.000 por mês |

## O tráfego

- **Enviar uma mensagem no chat** (100%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles chamam um card Model Inference para obter uma resposta de chat. Uma mensagem envia cerca de 800 tokens ao modelo (a pergunta mais o contexto; 1.600 no p95) e recebe cerca de 300 tokens de volta (600 no p95).

Uma resposta leva vários segundos para chegar inteira, então a janela do chat (o card Client) espera por ela até 30 s: defina o Timeout do Client como 30.000 ms.

Para o lançamento, o seu provedor já elevou a sua conta ao nível mais alto: cada chave de API (cada card Model Inference) tem 4.000 requisições e 1.000.000 de tokens por minuto. Não existe nível acima dele, e os cards mostram esses limites sem deixar você mudá-los. Uma chamada além do limite de uma chave é recusada com um HTTP 429 e conta como uma mensagem que falhou, a menos que o cliente tente de novo. Quando um provedor está com pouca capacidade, ele também pode cortar o seu limite por um tempo. Você pode ter mais de uma chave, e também pode usar um segundo provedor que serve um modelo comparável com os próprios limites, no mesmo nível. A cobrança é por token, ao mesmo preço em todos os provedores daqui, então o número de chaves e de provedores não a altera.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais três testes estão ocultos, e você vê apenas os nomes deles: **Dia de lançamento: 4 vezes o tráfego durante 4 minutos**, **O provedor do modelo fica sobrecarregado por 20 s** e **O provedor do modelo corta o seu limite por 40 s**. Um lançamento real dura horas; o teste dura 4 minutos, o suficiente para gastar a cota de um minuto. O teste de lançamento permite 5% de erros e 95% de disponibilidade, e os testes de sobrecarga e de corte de limite, 2% de erros e 98% de disponibilidade. O seu design precisa passar nos quatro.
