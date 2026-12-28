# Meu mundo

Aplicativo pessoal: tarefas, notas, compras, contas da casa, metas e dinheiro. Cada pessoa tem o próprio acesso e duas podem dividir um espaço. Roda no GitHub Pages e guarda os dados no Supabase, atrás de login.

- `index.html`, `app.css`, `app.js`: telas
- `logica.js`: leitura de faturas e extratos, categorias, duplicados, parcelas e previsão
- `nuvem.js`, `config.js`: login e dados
- `fontes/`: Fredoka, licença OFL
- `banco.sql`: tabelas e regras de acesso no Supabase

Nenhum dado financeiro fica neste repositório. A chave em `config.js` é a pública: o acesso aos dados depende do login e das regras (RLS) das tabelas `financas_*` (só da própria pessoa) e `mundo_*` (de quem participa do espaço).
Fotos e PDFs são lidos no próprio aparelho. Ao mudar arquivos, aumente a versão em `sw.js`.
