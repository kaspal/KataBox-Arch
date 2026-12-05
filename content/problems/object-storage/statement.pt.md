# Serviço de armazenamento de objetos

## O produto

Você mantém o próprio serviço de armazenamento de objetos da sua empresa para uma região, do jeito que um provedor de nuvem mantém o S3. Os clientes criam buckets e leem, escrevem e verificam objetos por chave por meio de uma API HTTP. Os bytes ficam em nós de dados. Cada objeto também tem uma linha em um índice de chaves: qual bucket e chave ele é, o tamanho e a versão, e quais nós de dados guardam os bytes dele. Toda requisição lê ou escreve esse índice antes de tocar em qualquer byte.

Uma escrita tem três passos. O front-end reserva a chave no índice, guarda os bytes em um nó de dados e depois faz o commit da nova versão no índice. Uma leitura procura a chave no índice e depois busca os bytes. Uma verificação de metadados (uma requisição HEAD) só lê o índice.

Os clientes não distribuem o tráfego por igual. Às vezes um cliente aponta uma frota inteira de enviadores de logs ou de jobs de backup para um único bucket.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico em um dia normal | 6.000 requisições/s |
| Latência p95 (até a resposta começar) | 400 ms ou menos |
| Taxa de erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 4.800 por mês |

## O tráfego

Há três tipos de requisição. Todos usam as mesmas 500.000.000 de chaves de objeto; alguns objetos são muito mais movimentados que outros (Zipf 0,8).

- **Ler um objeto** (60%, 3.600 por segundo). Passa por cartões de borda opcionais até o front-end, que procura a chave no índice e lê os bytes de um nó de dados.
- **Escrever um objeto** (30%, 1.800 por segundo). O front-end escreve no índice (reserva a chave), escreve os bytes em um nó de dados e escreve no índice de novo (faz o commit da versão).
- **Consultar os metadados de um objeto** (10%, 600 por segundo). O front-end só lê o índice.

O índice de chaves pode ser um banco de dados SQL ou NoSQL. Os nós de dados são cartões de armazenamento de objetos. Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais um teste oculto, do qual você vê só o nome: **Um cliente inunda um único bucket**. O seu design precisa passar nos dois.
