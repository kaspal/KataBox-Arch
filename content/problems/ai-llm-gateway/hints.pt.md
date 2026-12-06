## 1

O limite do provedor pertence à conta inteira, não a uma equipe. Se uma equipe envia quarenta vezes o tráfego de costume, de quem são as chamadas que recebem os 429? E se o único gateway para, quem ainda consegue chegar ao modelo?

## 2

Dê a cada equipe o próprio limite antes que as chamadas dela cheguem ao provedor: um Rate Limiter mantém um bucket por chave de API, então a inundação de uma equipe esvazia só o bucket dela. Faça-o contar tokens, e transforme os 55.000 tokens por minuto em tokens por segundo. Confira que nove equipes normais mais uma equipe no limite ficam abaixo dos 400.000 tokens por minuto da conta. E não deixe o gateway ser um único cartão.

## 3

Coloque um AWS ALB na frente de dois cartões API Gateway, LiteLLM (gateway de LLM), cada um conectado a um único Rate Limiter compartilhado (Token bucket no Redis) com a Contagem em Tokens (prompt + resposta), um Limite de 917 tokens por segundo e uma Rajada de 10.000 tokens. O limitador repassa as requisições a um App Server Go que chama um cartão de Inferência de modelo (Claude API).
