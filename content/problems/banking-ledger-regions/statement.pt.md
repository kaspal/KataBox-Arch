# Livro-razão bancário entre regiões

## O produto

Você mantém o livro-razão central de um banco de varejo. Todo pagamento com cartão, transferência e salário é lançado nele, e os apps, as agências e os parceiros do banco leem saldos dele o dia todo. O banco roda em mais de uma região de nuvem para que perder uma não o pare. A regra do regulador é simples: depois que o livro-razão confirmou um lançamento, ele nunca pode desaparecer, falhe o que falhar. Um lançamento que falha pode ser tentado de novo; um lançamento confirmado que some é dinheiro que o banco não consegue explicar. E nunca pode haver dois livros-razão que pensam, cada um, ser o verdadeiro.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Latência p95 | 800 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Lançamentos perdidos | Nenhum |
| Orçamento | US$ 2.600 por mês |

## O tráfego

Os apps e as agências do banco chegam à sua Ledger API, um App Server, passando por uma borda se você quiser uma. Há 10 milhões de contas.

- **Ler o saldo de uma conta** (70%). Um App Server lê o saldo no livro-razão SQL. Uma leitura vai para um membro do cluster de banco de dados na própria região do App Server, quando há um.
- **Lançar uma transferência** (30%). Um App Server grava o lançamento no primário do livro-razão, onde quer que ele esteja. Se o seu design conecta o App Server a um Coordination Service, ele primeiro pega um lock nele, e o lock só é concedido a um lado que alcança a maioria dos seus membros.

As réplicas do livro-razão copiam o primário de forma assíncrona por padrão, cerca de 50 ms atrás. Neste problema, quando um primário assíncrono morre, os lançamentos que ele confirmou nesse último trecho ainda não tinham chegado a nenhuma réplica: contam como perdidos. Um lançamento que dois primários aceitam, um de cada lado de uma partição de rede, conta como um conflito.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia útil normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **A região do primário apaga** e **A região do primário fica isolada por 30 s**. Os dois encontram sozinhos a região que contém o primário do livro-razão. O seu design precisa passar nos três.
