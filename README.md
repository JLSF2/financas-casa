# Finanças da Casa

App web (Next.js) para lançar os gastos do dia a dia, acompanhar o orçamento mensal da casa e ver um painel com os números. Os dados ficam numa planilha do Google Sheets. Roda na Vercel e pode ser instalado na tela inicial do iPhone.

## Como funciona

- **Lançar**: valor (formato de moeda automático), descrição, categoria, Pix/Cartão/Dinheiro/Mensalidade, data, quem pagou e foto do comprovante. No cartão dá para parcelar em até 24x (uma linha por mês).
- **Painel**: quanto ainda pode gastar, quanto dá por dia, últimos 7 dias, quem pagou (acerto meio a meio), gastos por categoria com limites, por dia e a lista de lançamentos (toque para editar ou apagar).
- **Evolução**: totais por mês num período, variação mês a mês e por categoria.
- **Mais**:
  - *Orçamento e limites*: orçamento do mês e limite por categoria (alerta a partir de 80%).
  - *Gastos fixos*: aluguel, internet, assinaturas... lançados sozinhos todo mês no dia escolhido.
  - *Fatura do cartão*: cadastro de vários cartões (nome, dono, fechamento e vencimento) e a fatura de cada um. No lançamento, escolhe-se o cartão.
  - *Resumo semanal*: notificação no celular toda segunda às 8h.
- **Sem internet**: o app abre offline e guarda os lançamentos no celular até a conexão voltar.

O app cria sozinho as abas que precisar na planilha: `Limites`, `Fixos`, `Cartões`, `Config` e `Notificações`, além das colunas `Origem`, `Comprovante` e `Cartão` em `Lançamentos`.

## Configuração (uma vez)

### 1. Conta de serviço do Google
1. Em https://console.cloud.google.com crie um projeto (ex.: "financas-casa").
2. Ative a **Google Sheets API** (APIs e serviços > Biblioteca).
3. Em APIs e serviços > Credenciais, crie uma **Conta de serviço**. Abra-a, vá em Chaves > Adicionar chave > JSON e baixe o arquivo.
4. Abra a planilha e **compartilhe** com o e-mail da conta de serviço (`...@...iam.gserviceaccount.com`) como **Editor**.

### 2. Vercel
1. Suba este código para um repositório no GitHub.
2. Em https://vercel.com/new importe o repositório.
3. Em Settings > Environment Variables cadastre as variáveis do `.env.example`:
   - `SPREADSHEET_ID`
   - `GOOGLE_SERVICE_ACCOUNT_EMAIL` (campo `client_email` do JSON)
   - `GOOGLE_PRIVATE_KEY` (campo `private_key` do JSON). Se der erro de chave, apague as duas variáveis acima e crie só `GOOGLE_SERVICE_ACCOUNT_JSON` com o conteúdo inteiro do arquivo JSON.
   - `APP_PIN` (o PIN que vocês vão digitar para entrar)
   - `PEOPLE` (ex.: `Leo,Ana`)
4. Faça o deploy.

### 3. Comprovantes (fotos)
Na Vercel, abra o projeto > **Storage** > **Create** > **Blob**, escolha acesso **Private** e conecte ao projeto. Isso cria a variável `BLOB_READ_WRITE_TOKEN` sozinha. Faça um redeploy.

### 4. Gastos fixos e resumo semanal (cron)
O `vercel.json` agenda a tarefa uma vez por dia em cada horário de lembrete, das 7h às 22h (Brasília): são 16 crons diários, dentro do limite do plano grátis da Vercel (só crons diários, até 100 por projeto, com até 59 min de atraso). Os fixos entram a partir das 8h. Para mudar os horários, edite `REMINDER_HOURS` em `components/reminderRules.ts` e rode `node scripts/gen-crons.mjs`. Recomendado: crie a variável `CRON_SECRET` na Vercel com um texto aleatório longo; a Vercel usa ela para chamar a tarefa e ninguém mais consegue.
As chaves das notificações são geradas pelo app e guardadas na aba `Config` (ou defina `VAPID_PUBLIC_KEY` e `VAPID_PRIVATE_KEY`).

### 5. iPhone
Abra o endereço do app no **Safari**, toque em Compartilhar > **Adicionar à Tela de Início**. Ele abre em tela cheia, como um app.
Para receber o resumo semanal (iOS 16.4 ou mais novo), abra o app pelo ícone, vá em Mais > Resumo semanal e toque em **Ativar notificações**. Cada um ativa no próprio celular.

## Rodar localmente
```bash
cp .env.example .env.local   # preencha os valores
npm install
npm run dev
```
