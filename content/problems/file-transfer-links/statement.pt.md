# Links para transferir arquivos grandes

## O produto

Você opera um serviço para enviar arquivos grandes, de algumas centenas de MB a dezenas de GB. Um remetente envia um arquivo e recebe um link; os destinatários abrem o link e o baixam. Os seus servidores nunca carregam os bytes. O app entrega links assinados, URLs de vida curta para um arquivo no armazenamento de objetos, e os navegadores do remetente e dos destinatários movem o arquivo, em partes de 16 MB, de e para o armazenamento de objetos diretamente.

Antes de um link entrar no ar, o arquivo enviado precisa ser verificado contra malware. Você usa um provedor externo de análise para isso. Uma análise é lenta: cerca de 1,5 segundo na mediana, até cerca de 4 segundos para arquivos grandes. O provedor aceita no máximo 300 análises por segundo.

## O que você precisa cumprir

| Meta | Alvo |
| --- | --- |
| Tráfego de pico | 500 requisições/s |
| Latência p95 (para um upload concluído, até o link dele estar no ar) | 10 s ou menos |
| Taxa de erros | 0,1% ou menos |
| Disponibilidade | 99,9% ou mais |
| Análises perdidas ou na fila de mensagens mortas | nenhuma |
| Orçamento | US$ 3.300 por mês |

## O tráfego

Há quatro tipos de requisição:

- **Baixar uma parte de um arquivo com um link assinado** (60%, 300 por segundo). Por cards de borda opcionais, direto para o armazenamento de objetos. Há 5.000.000 de partes de arquivo, e arquivos recentes são mais baixados (Zipf 0,9).
- **Enviar uma parte de um arquivo com um link assinado** (20%, 100 por segundo). Por cards de borda opcionais, direto para o armazenamento de objetos.
- **Criar um link de compartilhamento** (10%, 50 por segundo). O app registra o link e o assina, em um banco de dados.
- **Concluir um upload** (10%, 50 por segundo). O navegador do remetente avisa o app que todas as partes chegaram. O app registra o upload no banco de dados, o arquivo é enviado ao provedor de análise, e então o link é marcado como no ar no banco de dados. A requisição pode passar o trabalho a um broker e seus consumidores antes da análise, ou fazer a análise ela mesma. A latência dela é medida até o link estar no ar.

O provedor de análise é um serviço externo, com a latência e o limite acima.

## Os testes

Um teste é visível. Você pode executá-lo quantas vezes quiser:

- **Um dia normal**: o tráfego acima, no pico.

Mais um teste está oculto, e você vê apenas o nome dele: **O provedor de análise fica lento**. Seu design precisa passar nos dois.
