# Finanças da Casa

App web (Next.js) para lançar os gastos do dia a dia, acompanhar o orçamento mensal da casa e ver um painel com os números. Os dados ficam numa planilha do Google Sheets. Roda na Vercel e pode ser instalado na tela inicial do iPhone.

## Como funciona

- **Lançar**: valor, descrição, categoria, data, forma de pagamento e quem pagou. Cada lançamento vira uma linha na aba `Lançamentos`.
- **Orçamento**: define quanto a casa pode gastar em cada mês (aba `Orçamento`). O painel desconta os gastos desse valor.
- **Painel**: quanto ainda pode gastar, quanto dá para gastar por dia até o fim do mês, gasto por categoria, por dia e por pessoa, e a lista de lançamentos (com opção de apagar).
- **Sem internet**: o app abre offline e guarda os lançamentos no celular até a conexão voltar.
- **Categorias**: edite a aba `Categorias` da planilha; o app lê de lá.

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

### 3. iPhone
Abra o endereço do app no **Safari**, toque em Compartilhar > **Adicionar à Tela de Início**. Ele abre em tela cheia, como um app.

## Rodar localmente
```bash
cp .env.example .env.local   # preencha os valores
npm install
npm run dev
```
