# Serviço de avatares

## O produto

Você cuida das fotos de perfil de um app social. Todo item do feed, comentário e mensagem de chat mostra o avatar do autor, então uma única página pede dezenas deles. Cada avatar é uma imagem pequena de cerca de 8 KB, e ela só muda quando o dono envia uma nova. Os uploads são raros: uma pessoa escolhe uma foto de cerca de 1 MB, e um Worker a recorta e redimensiona para os tamanhos pequenos que o app mostra.

As pessoas veem um avatar em toda tela que abrem. Se os avatares carregam devagar, ou falham, o app inteiro parece quebrado.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 6.000 requisições/s |
| Leituras de avatar | 99% das requisições |
| Latência p95 | 200 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 24.000 por mês |
| Uploads perdidos | Nenhum |

## O tráfego

- **Mostrar um avatar** (99%). O app busca uma imagem de avatar. Há 10 milhões de avatares, e alguns deles, das pessoas que mais postam e conversam, são pedidos com muito mais frequência que o resto (uma popularidade Zipf 1,0). As imagens ficam no armazenamento de objetos, e a resposta pode ir para cache: uma CDN pode servi-la, ou o próprio armazenamento de objetos pode responder a requisição.
- **Enviar um avatar novo** (1%). O upload passa por um componente de borda, como um Load Balancer, e chega à Upload API, um App Server. Ela grava o original de 1 MB no armazenamento de objetos e publica um job de redimensionamento em um broker. Um Worker pega o job, redimensiona a foto e grava as imagens pequenas de volta no armazenamento de objetos. Este tipo é medido até a conclusão, até as imagens pequenas estarem gravadas.

O armazenamento de objetos responde uma leitura em cerca de 50 ms na mediana, com uma cauda mais lenta.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O pico da manhã (×3,5 por 20 s)** e **Uma CDN nova começa vazia**. Seu design precisa passar nos três, com erros abaixo de 0,1%.
