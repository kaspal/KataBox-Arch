## 1

Com um só provedor, o minuto ruim dele é o seu minuto ruim. Um segundo provedor só ajuda se suas chamadas realmente passarem para ele. Um provedor fora do ar é percebido em poucos segundos, mas um que aceita sua chamada e nunca responde parece saudável. Quanto tempo seu App Server espera por ele, e o que acontece com a mensagem que estava esperando?

## 2

Pare de esperar em algum momento: um timeout de chamada um pouco acima da sua resposta normal mais longa. Quando muitas chamadas a um provedor falharem, pare de enviar chamadas a ele por um tempo (um circuit breaker), para que as falhas não custem nada em vez de um timeout cada. Depois tente de novo a chamada que falhou: a próxima tentativa vai para o outro provedor. E o outro provedor precisa conseguir aguentar a carga inteira sozinho, dentro dos limites dele.

## 3

Coloque um AWS ALB na frente de 2 App Servers Go com Timeout da chamada de 5.000 ms, Circuit breaker com erros em 20% e Breaker aberto por 60 s. Coloque os App Servers em uma Zona de disponibilidade com um Service mesh Linkerd e Novas tentativas da mesh 3. Conecte-os a um cartão Claude API (4.000 requisições e 2.000.000 de tokens por minuto) e a um cartão OpenAI API (1.500 requisições e 1.000.000 de tokens por minuto), e defina o Timeout do cliente Web em 30.000 ms.
