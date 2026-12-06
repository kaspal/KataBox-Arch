# Redefinição de senha

## O produto

Você cuida do fluxo "Esqueceu a senha?" de um grande serviço web. Um usuário digita o endereço de e-mail, o seu serviço salva um token de redefinição de uso único e lhe envia um e-mail com um link. O usuário abre o link e define uma senha nova. O e-mail pode demorar um pouco, e ninguém se importa. O que incomoda os usuários é um e-mail que nunca chega. Um link também precisa funcionar exatamente uma vez: um token que define uma senha duas vezes é uma falha de segurança.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 400 requisições/s |
| Latência p95 | 1.000 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 1% ou menos |
| Orçamento | US$ 1.200 por mês |
| Mensagens perdidas | Nenhuma |

## O tráfego

- **Pedir um link de redefinição** (70%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles gravam um token de redefinição no armazenamento de dados. Depois o e-mail sai pelo provedor de e-mail. Se o App Server o entrega a uma Queue, um Worker o pega da Queue e chama o provedor. Sem Queue, o App Server chama o provedor ele mesmo, e a resposta espera por isso. A latência é medida desde a requisição até o provedor aceitar o e-mail.
- **Abrir o link e definir uma senha nova** (30%). A requisição pode passar por um Load Balancer, chega aos seus App Servers, e eles leem o token no armazenamento de dados e depois gravam nele: marcam o token como usado e salvam a senha nova. A maioria dos resgates é de tokens diferentes, mas 10% deles caem em um de 20 tokens que estão sendo abertos no mesmo momento.

O provedor de e-mail responde em cerca de 150 ms na mediana, com uma cauda lenta que chega a 800 ms no p99. Ele aceita no máximo 600 chamadas por segundo vindas de você.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes estão ocultos, e você vê apenas os nomes deles: **O provedor de e-mail fica fora do ar por 30 s** e **Scanners de e-mail abrem cada link duas vezes**. O seu design precisa passar nos três.
