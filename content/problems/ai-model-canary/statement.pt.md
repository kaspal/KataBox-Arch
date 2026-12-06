# Rollout canário de um modelo novo

## O produto

Você opera o recurso de "respostas sugeridas" de um app de e-mail: quando alguém abre um e-mail, três respostas curtas aparecem embaixo dele, escritas por um modelo de linguagem que você faz fine-tuning e hospeda por conta própria. O modelo roda no vLLM, nas suas próprias GPUs, atrás de um pequeno serviço de serving do modelo que monta o prompt, chama o modelo e verifica se a resposta são três respostas bem formadas. Toda semana o time de ML treina uma versão nova, e ela vai para produção com o deploy de um novo build desse serviço. A versão nova passou nos testes offline, mas testes offline deixam coisas passar, e um modelo pode falhar de jeitos que uma mudança de código não falha.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 60 requisições/s |
| Latência p95 | 2.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,5% ou menos |
| Orçamento | US$ 2.200 por mês |

## O tráfego

Há um tipo de requisição.

- **Sugerir respostas a um e-mail** (100%). A requisição pode passar por um Load Balancer e chega ao serviço de serving do modelo, que precisa ser um card Microservice. O serviço chama um card Model Inference com Tipo de modelo Chat. O prompt é o e-mail e a thread dele: cerca de 400 tokens em média, 900 no p95. A resposta tem cerca de 30 tokens, 60 no p95. Quem chama mantém seu slot durante a chamada inteira.

Rode o modelo no vLLM. Uma instância de vLLM custa US$ 734 por mês; por padrão ela trabalha em até 16 requisições ao mesmo tempo (seus Slots de lote por GPU), e cada requisição decodifica mais devagar quanto mais delas dividem a GPU.

Uma versão nova do modelo sai como um deploy do Microservice. O card tem três configurações de deploy: **Rollout por etapa** (a parcela das instâncias dele que recebe o novo build em cada etapa), **Tempo de observação** (quanto tempo cada etapa roda antes da próxima; 0 manda o build para todas de uma vez) e **Rollback automático** (as verificações de saúde revertem uma etapa quando a percebem). Sem rollback automático, um build ruim fica até alguém revertê-lo à mão.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O modelo novo quebra o formato de saída** e **O modelo novo é muito mais lento**. Seu design precisa passar nos três.
