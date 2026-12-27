# Supabase Auth: URLs de produção

Links de **redefinir senha**, **confirmação de e-mail** e **magic link** usam a configuração do projeto no Supabase. Se o e-mail apontar para `http://localhost:3000`, o **Site URL** do painel ainda está em desenvolvimento.

## Ajuste obrigatório (painel Supabase)

1. Abra [Supabase](https://supabase.com/dashboard) → seu projeto → **Authentication** → **URL Configuration**.
2. **Site URL:** `https://www.identidadeweb.com/login/`
3. **Redirect URLs** (adicionar cada linha, se ainda não existir):
   - `https://www.identidadeweb.com/login/**`
   - `https://www.identidadeweb.com/**`
   - `https://identidadeweb.com/**`
   - (opcional, dev local) `http://localhost:3000/**`
   - (opcional, dev local) `http://127.0.0.1:5500/**`
4. Salve.

Depois disso, **envie um novo** e-mail de recuperação. Links antigos expiram (`otp_expired`) e não podem ser reutilizados.

## E-mail enviado pelo painel (Users → Send password recovery)

Esse fluxo usa principalmente o **Site URL**. Por isso o passo acima é necessário; o código do site não controla esse envio.

## E-mail pela tela `/login/esqueci-senha.html`

O app chama `resetPasswordForEmail` com `redirectTo` para `https://www.identidadeweb.com/login/` (onde o usuário define a nova senha após clicar no link). A URL precisa estar na lista **Redirect URLs**.

Na página de entrada (`/login/`), o link **Esqueci minha senha** abre essa tela.

## Templates de e-mail (opcional)

Em **Authentication** → **Email Templates** → **Reset password**, o link costuma ser `{{ .ConfirmationURL }}`. Não é preciso colocar `localhost` no template; o Supabase monta a URL a partir de Site URL + token.