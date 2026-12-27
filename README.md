# Minhas contas

Aplicativo pessoal de controle financeiro. Roda no GitHub Pages e guarda os dados no Supabase, atrás de login.

- `index.html`, `app.css`, `app.js`: telas
- `logica.js`: leitura de faturas e extratos, categorias, duplicados, parcelas e previsão
- `nuvem.js`, `config.js`: login e dados
- `banco.sql`: tabelas e regras de acesso no Supabase

Nenhum dado financeiro fica neste repositório. A chave em `config.js` é a pública: o acesso aos dados depende do login e das regras (RLS) das tabelas `financas_*`.
Fotos e PDFs são lidos no próprio aparelho. Ao mudar arquivos, aumente a versão em `sw.js`.
