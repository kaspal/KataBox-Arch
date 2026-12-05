# Threads de comentários

## O produto

Você mantém os comentários abaixo das matérias de um site de notícias movimentado. Toda matéria tem uma thread, e todo leitor que rola a página para baixo a carrega. A maioria dos leitores só lê; alguns publicam um comentário. Há 100.000 threads, mas na maioria das noites os leitores se espalham por muitas delas. Em algumas noites uma notícia decola, e todo mundo quer a mesma thread ao mesmo tempo. Os leitores toleram um comentário aparecer um pouco atrasado. Não toleram uma thread que não carrega.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6.000 requisições/s |
| Latência p95 | 60 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 1.200 por mês |

## O tráfego

- **Carregar os comentários de uma thread** (96%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles leem a thread de um cache se houver um (cache-aside), e do armazenamento de dados em caso de falha de cache. Uma thread é lida como uma chave.
- **Publicar um comentário** (4%). A requisição pode passar por um load balancer, chega aos seus App Servers, e eles gravam o comentário no armazenamento de dados. Se houver um cache, o App Server depois atualiza a entrada dessa thread nele.

Os dois tipos de requisição escolhem uma thread entre 100.000, e algumas threads populares recebem a maioria delas (uma popularidade Zipf de 0,9). Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Uma noite normal**: o tráfego acima, no pico.

Outros dois testes são ocultos, e você vê apenas os nomes: **Uma thread viraliza** e **O cache é esvaziado em uma noite movimentada**. O seu design precisa passar nos três.
