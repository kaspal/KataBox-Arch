# Cache de prompts

## O produto

Você cuida de um site de aluguel por temporada. Os anfitriões escrevem seus anúncios no próprio idioma, e quando um hóspede abre um anúncio em outro idioma, seu serviço de tradução pede a um modelo de linguagem hospedado, a Claude API, que o traduza. O prompt é sempre montado do mesmo jeito: as mesmas instruções fixas, o texto do anúncio e o idioma do hóspede. Então todo hóspede que abre o mesmo anúncio no mesmo idioma envia ao modelo o mesmo prompt, palavra por palavra, e recebe a mesma resposta. Os anfitriões editam seus anúncios de vez em quando, e um hóspede precisa ver o texto novo em até uma hora.

Toda chamada ao modelo custa tokens, e sua conta tem limites por minuto. Seu trabalho é parar de pagar, e de esperar, por respostas que o modelo já deu.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 25 requisições/s |
| Latência p95 | 5.000 ms ou menos |
| Disponibilidade | 99% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 270.000 por mês |

## O tráfego

- **Traduzir um anúncio** (95%). A requisição pode passar por um card de borda, chega aos seus App Servers, pode ler um cache (cache-aside), e em uma falha de cache o App Server chama o modelo e coloca a resposta no cache. Há cerca de 1.000.000 de pares de anúncio e idioma, e alguns são abertos com muito mais frequência que outros (uma popularidade Zipf de 0,7).
- **Traduzir um anúncio em destaque** (5%). A mesma rota, para os 50 anúncios da página inicial, em 8 idiomas: 400 prompts distintos, cada um mais ou menos tão popular quanto os outros.

Um prompt tem cerca de 1.200 tokens (2.200 no p95: as instruções e o anúncio) e a tradução cerca de 120 tokens (220 no p95). Uma tradução ocupa cerca de 2 KB em um cache. Seu card Model Inference é a Claude API com as velocidades padrão. Sua conta permite 3.000 requisições por minuto e 3.000.000 de tokens por minuto; você não pode aumentar esses limites (o simulador os aplica a todo card Claude API, e o Inspector os mostra, somente leitura). O hóspede espera pela tradução, então o modo da API fica em Tempo real. Uma chamada acima de um limite é recusada com um 429 e conta como requisição que falhou. O cliente desiste depois de 5 s.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **Uma campanha de férias coloca 50 anúncios na página inicial**. Seu design precisa passar nos dois.
