# Leilão de anúncios em tempo real

## O produto

Você opera o serviço de leilão de uma ad exchange. Cada vez que uma página web ou um app tem um espaço de anúncio livre, uma ad exchange envia a você uma requisição de lance e espera sua resposta. Você consulta o que sabe sobre o usuário, pergunta aos licitantes quanto vão pagar e devolve o resultado. A exchange dá só alguns milissegundos: uma resposta que chega tarde demais não vale nada, e o espaço de anúncio vai para outra pessoa. Um lance faltando de vez em quando tudo bem. Um leilão lento, não.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 20.000 rps |
| Latência p95 | 100 ms ou menos |
| Latência p99 | 150 ms ou menos |
| Taxa de erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.200 por mês |

## O tráfego

As requisições vêm dos servidores das ad exchanges, não de pessoas.

- **Fazer um leilão de anúncios** (100%). Um App Server lê o perfil do usuário no armazenamento de perfis (um cache), depois chama os licitantes e fecha o leilão com os lances que tem. A chamada aos licitantes é opcional: se ela falha ou demora demais, o leilão ainda fecha, só que sem esses lances. Há 5 milhões de perfis de usuário, e alguns usuários aparecem com muito mais frequência que outros.

Os licitantes são um provedor externo. Uma chamada representa todos eles juntos, então o licitante mais lento define quanto ela demora: cerca de 30 ms na mediana e 90 ms no p99. Um App Server mantém seu slot durante a chamada inteira.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Uma hora normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê só os nomes deles: **Um licitante grande fica lento** e **Horário nobre**. Seu design precisa passar nos três.
