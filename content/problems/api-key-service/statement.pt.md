# Serviço de chaves de API

## O produto

Você cuida da verificação de chaves por trás de uma plataforma pública de APIs. Toda chamada que um cliente faz leva uma chave de API, e os gateways da plataforma perguntam a este serviço se a chave é válida e a qual conta ela pertence antes de fazer qualquer outra coisa. A resposta está no caminho de toda requisição, então precisa ser rápida. Quando um cliente revoga uma chave, porque ela vazou ou porque ele a rotaciona, a chave antiga precisa parar de funcionar em segundos. Uma chave que ainda funciona alguns minutos depois de revogada é uma brecha de segurança.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 15.000 requisições/s |
| Leituras | 99,9% das requisições |
| Latência p95 | 40 ms ou menos |
| Disponibilidade | 99,9% ou mais |
| Orçamento | US$ 1.200 por mês |
| Verificações desatualizadas | 3% ou menos |

Uma verificação é desatualizada quando responde a partir de uma cópia da chave mais antiga que a última revogação ou rotação dessa chave.

## O tráfego

Os dois tipos de requisição vêm dos gateways, passam por um componente de borda, como um Load Balancer, e chegam a um App Server, a Key check API.

- **Verificar uma chave de API** (99,9%). O App Server pode olhar primeiro em um Cache e, se não encontrar, lê a chave do armazenamento de dados. Há 200.000 chaves ativas de cerca de 1 KB cada, e o uso delas segue uma curva Zipf 1,1: alguns grandes clientes fazem a maior parte das chamadas.
- **Revogar ou rotacionar uma chave** (0,1%). O App Server grava a mudança no primário do banco de dados. As revogações se espalham por todas as chaves, só um pouco mais frequentes nas mais usadas.

O App Server mantém seu slot enquanto espera o Cache e o banco de dados, então um banco de dados lento segura seus slots por mais tempo.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais dois testes são ocultos, e você vê apenas os nomes: **O lançamento de um cliente triplica o tráfego** e **Um vazamento: todos rotacionam suas chaves**. Seu design precisa passar nos três.
