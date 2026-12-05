# Etiquetagem de conteúdo

## O produto

Você cuida de um app de compartilhamento de fotos. Quando alguém envia uma foto, um classificador de imagens olha para ela e adiciona etiquetas como "praia", "cachorro" ou "bolo de aniversário", para que as pessoas possam buscar depois na sua biblioteca e o app possa agrupar as fotos em álbuns. Você hospeda o classificador por conta própria no NVIDIA Triton, hoje em um servidor com GPU. Ninguém espera pelas etiquetas: o upload termina quando a foto está guardada em segurança, e tudo bem se as etiquetas aparecerem um pouco depois. Mas um upload que falha é uma lembrança perdida, e toda foto precisa ser etiquetada no fim.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 250 uploads/s |
| Latência p95 até a conclusão | 5 s ou menos (foto guardada e etiquetada) |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Mensagens perdidas | Nenhuma |
| Orçamento | US$ 6.500 por mês |

## O tráfego

Há um tipo de requisição.

- **Enviar uma foto** (100%). O upload pode passar por um load balancer e chega aos seus App Servers. O App Server guarda a foto no Object Storage. Depois a foto vai para um card Model Inference com Tipo de modelo definido como Classificador, e as etiquetas que ele devolve são gravadas em um NoSQL Store. O App Server pode fazer essas duas chamadas sozinho, ou publicar a foto em um broker para um Worker fazê-las.

A latência é medida até a conclusão: do momento em que o upload chega até suas etiquetas ficarem guardadas. Para o classificador, uma foto tem em média cerca de 600 tokens de patches de imagem (até cerca de 1.000), e a resposta é um conjunto de rótulos. No Triton uma foto leva cerca de 130 ms, e cada instância de GPU trabalha em até 64 fotos ao mesmo tempo (seus Slots de lote por GPU). Quem chama mantém o seu slot durante toda a chamada.

A etapa do modelo é obrigatória: toda foto precisa ser etiquetada.

## Os testes

Um teste é visível. Você pode rodá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste é oculto, e você vê só o nome dele: **Meia-noite do Ano-Novo**. Seu design precisa passar nos dois.
