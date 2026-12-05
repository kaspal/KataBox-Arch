# Sessionização de clickstream

## O produto

Você mantém o analytics por trás de um grande site de compras. Cada clique no site (uma visualização de página, uma busca, um "adicionar ao carrinho") é enviado ao seu backend, e a equipe de produto quer a sessão atual de cada usuário em uma tabela que possa ler: quais páginas, em que ordem, quanto tempo até agora. Um coletor Go recebe os cliques e os escreve em um stream Kafka. Um processador de streams lê o stream, mantém cada sessão aberta no estado dele, com chave por usuário, e escreve cada sessão atualizada em uma tabela NoSQL.

Os analistas leem essa tabela a cada poucos segundos, então uma sessão deve mostrar um clique poucos segundos depois que ele acontece. Eles têm mais um pedido: quando o processador cai e reinicia, ele não pode escrever uma avalanche de atualizações de sessão repetidas na tabela. Eles aguentam o equivalente a alguns segundos (no máximo 6.000 resultados repetidos por queda, 15 s de cliques no pico), mas não minutos.

## O que você precisa cumprir

| Objetivo | Meta |
| --- | --- |
| Tráfego de pico | 400 cliques/s |
| p95 do tempo do clique até a tabela de sessões | 10 s ou menos |
| Disponibilidade | 99,9% ou mais |
| Erros | 0,1% ou menos |
| Cliques perdidos | nenhum |
| Resultados repetidos (duplicados) por queda | 6.000 ou menos |
| Orçamento | US$ 2.500 por mês |

## O tráfego

- **Registrar um clique** (100%). O clique pode passar por um load balancer, chega aos seus App Servers, entra em um Stream, é processado por um Processador de streams e é escrito em um armazenamento de dados. Ele é medido até o resultado chegar ao armazenamento de dados. Há 1.000.000 de usuários, e alguns são muito mais ativos que outros (uma popularidade Zipf de 0,8).

Como modelar as sessões:

- Uma sessão real termina depois de 30 minutos sem cliques. O simulador roda por um ou dois minutos, não horas, e não tem janelas de sessão, então o tempo está em escala reduzida: modele uma sessão como uma janela deslizante (**Janela** `sliding`) com uma **Duração da janela** de 60 s e um **Deslocamento** de 1 s. O processador então atualiza a sessão de cada usuário a cada segundo. Mantenha o **Atraso do watermark** em 5 s.
- Cada sessão aberta guarda cerca de **128 KB** de estado (o caminho de cliques, os timestamps e os atributos): defina o **Estado por chave** em 128 KB.
- Uma vaga de Processador de streams processa 20.000 registros simples por segundo (o padrão de **Registros por segundo por slot**). Uma janela deslizante custa janela ÷ deslocamento vezes isso por clique: aqui, 60 vezes.
- Quando o estado do processador é maior que a **Memória** dele vezes as **Instâncias**, ele transborda para o disco, e o simulador deixa cada registro 4 vezes mais lento.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego descrito acima, no pico.

Há mais dois testes ocultos, dos quais você vê só o nome: **O processador de streams cai** e **Quatro vezes mais usuários**. O seu design precisa passar nos três.
