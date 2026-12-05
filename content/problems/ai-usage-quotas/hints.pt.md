## 1

Vinte clientes dividem uma conta de provedor. Se um deles enviar sessenta vezes o tráfego habitual, as chamadas de quem recebem os 429 do provedor? E quando um registro de uso não consegue chegar ao warehouse, onde ele espera?

## 2

Segure cada cliente no seu plano antes que as chamadas dele cheguem ao provedor: um Rate Limiter mantém um bucket por chave de API, então o loop de um cliente esvazia só o bucket dele. Faça-o contar tokens, e converta 60.000 tokens por minuto em tokens por segundo. Verifique se dezenove clientes normais mais um na sua cota ficam abaixo de 1.000.000 de tokens por minuto. Para os registros de uso, escolha um broker que mantenha um registro até o warehouse aceitá-lo.

## 3

Apps dos clientes (Timeout 30.000 ms) → API Gateway LiteLLM → Rate Limiter (Redis token bucket) com Contagem em Tokens, Limite de 1.000 tokens por segundo e Rajada de 15.000 tokens → App Server Go → Claude API. O App Server também publica cada registro de uso em um Stream Apache Kafka; um Worker Celery o consome e grava em um Data Warehouse ClickHouse.
