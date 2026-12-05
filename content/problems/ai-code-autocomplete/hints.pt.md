## 1

Uma sugestão em uma GPU ociosa leva cerca de 50 ms, então um orçamento de 150 ms parece generoso. O que acontece com esse tempo quando as GPUs estão ocupadas, quando a digitação quadruplica e quando um cartão some? E será que cada tecla precisa mesmo de uma GPU?

## 2

Duas coisas mantêm você dentro do orçamento. Primeiro, folga: um lote mais cheio escreve cada sugestão mais devagar, e um lote cheio faz as requisições esperarem, então planeje GPUs que fiquem bem longe de encher com quatro vezes o tráfego, distribuídas em cartões do mesmo tamanho para que a perda de um deixe o suficiente. Segundo, um cache na frente do modelo: um prefixo idêntico recebe a mesma sugestão, e cada requisição que o cache responde é uma que as GPUs nunca veem, com quatro vezes o tráfego também. Compare o preço de um cache com o preço das GPUs que ele economiza.

## 3

Coloque um AWS ALB na frente de 6 App Servers Go. Eles leem um Cache Redis com 4 GB de Memória e um TTL de 3.600 s e, em uma falha de cache, chamam três cartões vLLM on GPU, cada um com 2 Instâncias, os Slots de lote por GPU em 64 e as velocidades do modelo dadas no enunciado. No Web client, defina o Timeout em 2.000 ms, as Novas tentativas em 2, o Backoff entre tentativas em 20 ms e o Jitter do backoff em Completo (espera aleatória).
