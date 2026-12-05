# Busca na web

## O produto

Você opera um mecanismo de busca na web. As pessoas digitam uma consulta e esperam uma página de resultados num piscar de olhos. Por trás da caixa de busca, um crawler continua encontrando páginas e enviando-as para serem indexadas. As consultas não se distribuem por igual: um pequeno conjunto de buscas populares forma uma grande parte delas, e quando algo acontece no noticiário, um número enorme de pessoas busca a mesma coisa ao mesmo tempo. Resultados de alguns minutos atrás não são problema. Uma caixa de busca que devolve erros é.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 8.000 rps |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Taxa de erros | 0,1% ou menos |
| Orçamento | US$ 3.100 por mês |

## O tráfego

As requisições chegam aos seus App Servers, passando por uma borda se você quiser uma.

- **Buscar na web** (95%). Um App Server executa a consulta em um Search Index, passando por um Cache se você acrescentar um. Há 1.000.000 de consultas diferentes, e algumas populares recebem uma grande parte delas (Zipf 1,0).
- **Indexar uma página rastreada** (5%). Um App Server grava a página no Search Index. As escritas vão para o primário do índice. Há 10.000.000 de páginas diferentes.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **Um nó de busca cai** e **Todo mundo busca a mesma coisa**. O seu design precisa passar nos três.
