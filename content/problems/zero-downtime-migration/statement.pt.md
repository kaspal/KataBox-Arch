# Migração de esquema sem parada

## O produto

Você opera o serviço de pedidos de uma loja online. Seus 120 milhões de pedidos vivem em um primário PostgreSQL. O time está mudando o esquema: todo pedido ganha uma coluna nova, a região de entrega, pela qual um novo recurso vai filtrar. A loja não pode sair do ar por causa disso.

A maior parte da migração já foi feita com segurança. A coluna foi adicionada como anulável, o que é instantâneo. O app já a grava em todo pedido novo. O que falta é o backfill: calcular a região de todo pedido existente e gravá-la, bloco por bloco, no mesmo primário que atende o tráfego ao vivo. O time de dados quer a coluna completa antes do lançamento do recurso, o que deixa uma noite: 6 horas.

Você inicia o backfill tarde da noite, quando o tráfego está baixo. O tráfego da manhã chega enquanto ele ainda está rodando.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego ao vivo | 1.000 requisições/s à noite, até 3.000 de dia |
| Latência p95 (requisições ao vivo) | 100 ms ou menos |
| Erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Prazo do backfill | 360 s de tempo simulado (6 horas) |
| Orçamento | US$ 1.150 por mês |

O tempo é escalado neste problema: um segundo simulado representa um minuto real.

## O tráfego

- **Carregar um pedido** (70% do tráfego ao vivo). Um App Server lê o pedido em um armazenamento de dados.
- **Criar ou atualizar um pedido** (30%). Um App Server grava o pedido no primário do banco de dados.
- **Fazer o backfill da coluna nova**: um job, iniciado em 0 s. Ele tem 600 tarefas, uma por bloco de 200.000 pedidos. Um cartão Batch roda as tarefas, uma por executor de cada vez. Cada tarefa leva cerca de 0,05 s de trabalho mais os 200 ms de overhead por tarefa do cartão, depois faz uma escrita no primário SQL por uma conexão Consulta a partir do cartão Batch. A atualização de um bloco grava cerca de 25 MB, e o tempo do SQL cresce com o tamanho da escrita, então cada uma ocupa um slot do banco por cerca de 2 s. O job termina quando a escrita da última tarefa termina.

Seu time de banco de dados roda um único tamanho de instância. Mantenha a **concorrência** de todo cartão SQL em **32** (o dobro das suas 16 vCPUs): ele pode rodar 32 comandos ao mesmo tempo, e o resto espera na fila dele. Tudo no primário divide esses 32 slots: leituras ao vivo, escritas ao vivo e os blocos do backfill.

Não há serviços externos neste problema.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **O backfill em uma noite tranquila**: o tráfego ao vivo na taxa noturna por 420 s, com o backfill começando em 0 s.

Mais um teste é oculto, e você vê só o nome dele: **O pico da manhã chega no meio do backfill**. Os dois testes avaliam o p95 e os erros das requisições ao vivo e o prazo do backfill. Seu design precisa passar nos dois.
