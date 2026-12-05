# Códigos QR

## O produto

Você opera um serviço de códigos QR. Lojas, restaurantes e organizadores de eventos se cadastram, digitam um link e recebem um código. Eles colocam a imagem do código nas suas páginas web, nos seus e-mails e nos seus apps, com um link de imagem simples que aponta para o seu serviço. Então, toda vez que alguém abre uma dessas páginas ou e-mails, a imagem é carregada a partir de você.

Um código é criado uma vez e nunca muda depois disso. Os seus App Servers o desenham: eles leem as configurações do código no object storage e renderizam o PNG. Renderizar não é de graça. Leva cerca de 30 ms de trabalho de um App Server, e ele mantém o seu slot durante toda a requisição, incluindo a leitura no object storage.

## O que você precisa atender

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 2.000 requisições/s |
| Visualizações de imagem | 99,5% das requisições |
| Latência p95 | 300 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Orçamento | US$ 7.500 por mês |

## O tráfego

- **Mostrar a imagem de um código** (99,5%). A requisição pode passar por componentes de borda, como uma CDN ou um load balancer, e então chega a um App Server, que lê o código no object storage e renderiza a imagem. A resposta é a mesma para todos e pode ser armazenada em cache. Há 5 milhões de códigos, e os populares (o cardápio de uma grande rede, a página de ingressos de um festival) recebem a maior parte das visualizações (uma popularidade Zipf de 0,9).
- **Criar um código** (0,5%). Um App Server renderiza o novo código e o grava no object storage.

Defina o tempo de serviço dos seus App Servers como os 30 ms que leva para renderizar um código.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê apenas o nome dele: **Sai um e-mail de campanha**. O seu design precisa passar nos dois.
