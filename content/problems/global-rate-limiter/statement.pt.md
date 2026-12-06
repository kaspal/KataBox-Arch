# Limitador de taxa global

## O produto

Você vende uma API de busca de endereços para empresas: envie um endereço, receba de volta suas coordenadas. Ela roda em duas regiões, us-east e eu-west, e as chamadas de cada cliente vão para a mais próxima. Toda busca chama um provedor de dados de mapas, e seu contrato com ele permite 1.700 chamadas por segundo para a sua conta inteira. Acima disso, ele responde "429 Too Many Requests" para todo mundo, incluindo seus melhores clientes.

Então a chave de API de cada cliente tem um limite de plano: **500 buscas por segundo, no mundo todo**. É um único número para as duas regiões juntas, não 500 em cada uma. Ele existe para que nenhum cliente sozinho, por pior que o código dele se comporte, consiga esgotar a capacidade do provedor que todos compartilham.

Mais duas regras vêm da experiência. Uma busca não pode esperar uma chamada à outra região só para conferir um contador: os clientes da Europa pagariam pelo oceano em toda requisição. E o limitador é uma rede de segurança, não parte do produto: se o armazenamento de contadores dele falhar, as buscas precisam continuar funcionando.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 1.000 requisições/s |
| Latência p95 | 150 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 450 por mês |

## O tráfego

Metade das chamadas de cada cliente vem das Américas e metade da Europa. Uma chamada passa por pelo menos um componente de borda, depois por um App Server da Lookup API, que chama o provedor de dados de mapas (cerca de 30 ms na mediana, e no máximo 1.700 chamadas por segundo para a conta).

- **Buscar um endereço** (60%). Chamadas das chaves de 20 clientes comuns, cerca de 30 por segundo por chave.
- **O maior cliente geocodifica suas entregas** (39%). Uma chave, cerca de 390 chamadas por segundo: perto do seu plano, e todas legítimas.
- **Chamadas do job descontrolado de um cliente** (1%). Mais uma chave, marcada como abusiva. Recusar as chamadas extras dela conta como sucesso; recusar as chamadas de qualquer outro conta como erro.

Você pode colocar cards em regiões. Uma chamada entre duas regiões leva 70 ms em cada sentido. Um Rate Limiter mantém um token bucket por chave de API, no seu próprio armazenamento de contadores: dois cards limitadores nunca compartilham suas contagens. Sua prop On failure decide o que acontece quando esse armazenamento se perde: Closed recusa toda requisição, Open deixa toda requisição passar, sem limite.

## Os testes

Dois testes são visíveis. Você pode rodá-los quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.
- **Um limitador perde seu armazenamento de contadores**: aos 20 s, o primeiro card Rate Limiter do seu design perde seu armazenamento por 30 s.

Mais um teste é oculto, e você vê só o nome dele: **O job de um cliente sai do controle no mundo todo**. Seu design precisa passar nos três.
