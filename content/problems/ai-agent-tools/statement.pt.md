# Agente de suporte com ferramentas

## O produto

Sua loja online está adicionando um agente de suporte. Um cliente pergunta algo sobre um pedido ("onde está meu pacote?", "quero meu dinheiro de volta"), e a página de ajuda entrega a requisição ao seu backend como uma tarefa. Um worker executa a tarefa como um agente: pergunta a um modelo de linguagem hospedado o que fazer, chama as ferramentas que o modelo pede, entrega os resultados ao modelo e repete até o modelo escrever a resposta, que então é enviada por e-mail ao cliente. As ferramentas são APIs: seu próprio sistema de pedidos, o rastreamento de pacotes da transportadora e o provedor de pagamentos. Ninguém acompanha a tarefa enquanto ela roda, mas os clientes esperam uma resposta em meio minuto, e uma tarefa nunca pode se perder.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2 tarefas/s |
| Latência p95 até a conclusão | 25 s ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 100.000 por mês |
| Tarefas perdidas | Nenhuma |

## O tráfego

Cada tarefa chega aos seus App Servers, possivelmente passando por um componente de borda, e eles a publicam em um broker. Um Worker a pega dali e faz ele mesmo todas as chamadas da tarefa, uma depois da outra:

- **Responder uma pergunta sobre um pedido** (80%): o modelo, depois o sistema de pedidos (`orders`), depois o rastreamento da transportadora (`tracking`), depois o modelo de novo para a resposta.
- **Processar um reembolso** (20%): o modelo, o sistema de pedidos, o modelo, o rastreamento da transportadora, o modelo, o provedor de pagamentos (`payments`) e o modelo mais uma vez. Quatro chamadas ao modelo em vez de duas.

Cada chamada ao modelo envia cerca de 1.500 tokens (a conversa até ali mais os resultados das ferramentas; 3.000 no p95) e recebe cerca de 100 de volta (250 no p95). O modelo é o flavour Claude API de Model Inference. Mantenha o Tempo até o primeiro token e as velocidades como estão: eles descrevem o provedor, não o seu design. Sua conta permite **4.000 requisições** e **2.000.000 tokens por minuto**: o simulador aplica esses limites a todo card Claude API (o Inspector os mostra, somente leitura).

As ferramentas são acessadas pela rede, sem card próprio:

| Ferramenta | Mediana | p99 |
| --- | --- | --- |
| `orders` | 80 ms | 400 ms |
| `tracking` | 300 ms | 1.500 ms |
| `payments` | 200 ms | 800 ms |

O agente não consegue seguir sem o sistema de pedidos nem sem o provedor de pagamentos: quando uma dessas chamadas falha, a tarefa falha. Ele consegue seguir sem o rastreamento: quando a chamada de rastreamento falha, ou o Worker para de esperar por ela, o agente continua e responde a partir do registro do pedido. Um Worker mantém seu slot durante a tarefa inteira, incluindo cada chamada pela qual está esperando.

A latência é medida até a conclusão: do momento em que a tarefa chega até a última resposta do modelo voltar.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico, por 2 minutos.

Outros dois testes são ocultos, e você vê só os nomes deles: **A API de rastreamento da transportadora demora 40 s por chamada** e **Semana de devoluções: cinco vezes os reembolsos**. Uma semana de devoluções real dura dias; o teste roda essa mistura por 2 minutos. Seu design precisa passar nos três.
