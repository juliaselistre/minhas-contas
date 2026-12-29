# Nosso Mundo

Aplicativo pessoal para duas pessoas: carinhas de humor, casa com foguinho e ofensiva, tarefas, agenda, remédios, notas, compras, metas e uma área separada de dinheiro. Roda no GitHub Pages e guarda os dados no Supabase, atrás de login.

- `index.html`, `app.css`, `app.js`: telas
- `logica.js`: leitura de faturas e extratos, categorias, duplicados, parcelas e previsão
- `nuvem.js`, `config.js`: login, dados e avisos
- `servidor/`: função que envia os avisos, atende o widget e lê e escreve agendas no formato iCal e busca os itens da nota fiscal pelo QR Code, recebe as notificações de banco encaminhadas pelo celular (Edge Function `nosso-mundo`)
- `widget-android/`: código do aplicativo do widget (montado com `monta.sh`; a chave de assinatura não fica aqui) e `baixar/`, o arquivo pronto
- `fontes/`: Baloo 2 e Nunito, licença OFL
- `banco.sql`: tabelas e regras de acesso no Supabase

Nenhum dado pessoal fica neste repositório. A chave em `config.js` é a pública: o acesso depende do login e das regras (RLS) das tabelas `financas_*` (só da própria pessoa) e `mundo_*` (de quem participa do espaço).
Fotos e PDFs são lidos no próprio aparelho. Ao mudar arquivos, aumente a versão em `sw.js`.
