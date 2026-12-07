# Benesse NR-1 — Avaliação de fatores de riscos psicossociais

Plataforma operada pelo(a) consultor(a) da Benesse para conduzir, junto às empresas clientes, a avaliação de fatores de riscos psicossociais exigida no GRO/PGR (NR-1), com pesquisa anônima, inventário de riscos, plano de ação e laudo assinado pelo(a) psicólogo(a) responsável.

> **Origem:** evolução do protótipo "Benesse Health Monitor" (painel de CID/absenteísmo gerado no AI Studio). O CID/absenteísmo continua, mas como **indicador de apoio**, agregado e opcional — o núcleo agora é a avaliação psicossocial.

## Fluxo

1. **Cliente** → cadastra unidades/setores e nº de colaboradores.
2. **Avaliação** → congela instrumento (versão), grupos e headcount; mínimo de respondentes por grupo (padrão 5).
3. **Coleta** → emite códigos únicos e descartáveis por grupo (até o headcount); colaboradores respondem em `/responder` (sem login, anônimo, mobile).
4. **Resultados** → escore 0–100 por dimensão, % de expostos, mapa por unidade/setor com k-anonimato.
5. **Inventário de riscos** → sugestões geradas dos resultados (probabilidade × severidade); o profissional revisa cada item.
6. **Plano de ação 5W2H** e **ações realizadas** (ginástica laboral etc.).
7. **Laudo** → psicólogo(a) assina (nome + CRP + hash de integridade); a avaliação trava para edição; reabrir remove a assinatura.
8. **Relatórios imprimíveis/PDF:** executivo, inventário (anexo PGR), plano 5W2H, por unidade/setor, participação e metodologia, evolução (comparativo entre avaliações), absenteísmo/CID (opcional) e dossiê completo.

Perfis: **admin** (usuários, auditoria), **psicólogo(a)** (valida instrumento, assina/reabre laudo), **consultor(a)** (opera). Enquanto não assinado, todo relatório sai marcado **RASCUNHO**.

## Decisões de privacidade (LGPD) incorporadas

- Respostas **não guardam** código, usuário, IP nem horário; o código fica só como hash e com a data (sem hora) de uso.
- Resultados só para grupos com ≥ k respondentes + **supressão complementar** (impede dedução por subtração do total).
- Importação de atestados **recusa** arquivos com colunas de dados pessoais (nome, CPF, e-mail…); IDs são **pseudonimizados** (HMAC com segredo próprio) antes de gravar; a API **nunca devolve linhas individuais** e agrupa CIDs raros em "Outros".
- IA (Gemini) roda **só no servidor**, recebe apenas dados agregados (sem nome da empresa) e produz **rascunho** para revisão humana.
- Auditoria de ações sensíveis; senhas com scrypt; sessões revogáveis; CSRF por checagem de origem; limites de tentativas; cabeçalhos de segurança (helmet/CSP em produção).

## Rodando

```bash
npm ci
cp .env.example .env     # defina APP_SECRET, ADMIN_PASSWORD e (opcional) GEMINI_API_KEY
npm run dev              # http://localhost:3000
npm test                 # unitários + integração da API
npm run lint             # tsc --noEmit
npm run build && npm start   # produção (exige APP_SECRET)
```

Na primeira execução é criado o administrador (`ADMIN_EMAIL`/`ADMIN_PASSWORD`; se a senha não for definida, é gerada e mostrada **uma vez** no console). O banco é SQLite (`DATABASE_PATH`, padrão `./data/benesse.db`) — em produção use volume persistente **com backup**.

## Estrutura

```
shared/   lógica pura e testada (instrumento, pontuação, k-anonimato, matriz de risco, CSV, métricas)
server/   Express + SQLite (db.ts, auth.ts, app.ts, ai.ts, index.ts)
src/      React (pages/: Client, Campaign, Report, Survey, Admin…)
tests/    Vitest (shared + API ponta a ponta)
```

## Instrumentos: escolha e edição pela psicóloga (por cliente)

O motor é **agnóstico ao questionário**. Em **Instrumentos** a psicóloga (ou admin) pode:

- **Usar um modelo da biblioteca** (vira rascunho próprio, 100% editável): *Benesse (rascunho próprio, 30 itens)*, *HSE-IT (35 itens, 7 dimensões — tradução de trabalho)* e *Em branco*.
- **Editar tudo no navegador**: nome/descrição, escala de resposta, pontos de corte, dimensões (severidade padrão), itens (texto, dimensão, polaridade risco/protetivo, escala própria por item, ordem), com validação em tempo real.
- **Importar itens por CSV** (`dimensao;texto;polaridade;escala`, com modelo para baixar) — o caminho para trazer uma versão validada (ex.: COPSOQ III brasileiro, EACT) obtida na fonte/licença oficial.
- **Duplicar** como nova versão/novo id, **excluir** (se não usado) e **validar** (somente psicólogo(a); qualquer edição remove a validação).
- **Escolher o instrumento preferencial de cada cliente** (pré-seleciona ao criar avaliações; ainda pode mudar por avaliação).

Regras de integridade: um instrumento **usado em avaliação fica congelado** (só duplicando como nova versão), e cada avaliação guarda id+versão, então relatórios antigos continuam reproduzíveis.

**Atenção aos modelos:** nenhum vem validado. O HSE-IT incluído é uma **tradução de trabalho reconstituída sem acesso ao texto oficial** (os hosts da HSE e da rede COPSOQ estavam bloqueados no ambiente de desenvolvimento) e **sem validação transcultural no Brasil**: conferir com a fonte oficial e termos de uso. O **COPSOQ III não foi incluído** (itens não disponíveis para conferência); importe a versão licenciada/validada via CSV. A tela também traz um catálogo de referência (COPSOQ III, JCQ, ERI, EACT/ITRA) **sem itens** e com informações resumidas a confirmar nas fontes.

Pesquisa existente na web (a confirmar pela profissional):

- **COPSOQ III** — a rede informa uso comercial livre seguindo as diretrizes ([copsoq-network.org](https://copsoq-network.org/guidelines)); validações brasileiras preliminares (tese USF, 2020; dissertação Lusófona, 2024) apontam estrutura de 7 fatores.
- **HSE-IT** — sem validação brasileira publicada encontrada; os parâmetros de comparação da HSE são britânicos.
- **Modelo próprio** — viável: o MTE informa que o uso de questionários não é obrigatório e que a organização define a metodologia, desde que documentada e validada.

## Pontos regulatórios em aberto (confirmar com SST/jurídico)

- A inclusão dos riscos psicossociais no GRO/PGR vem da Portaria MTE 1.419/2024; o CFP sustenta que a avaliação psicológica é privativa de psicólogos (Resolução CFP 14/2023), enquanto o FAQ do MTE (maio/2026) não define categoria profissional específica. A decisão de ter psicóloga responsável é prudente, mas a posição dos órgãos pode evoluir.
- Há relatos de suspensão temporária de penalidades por decisão do STF em 2026; **verifique o estado atual** antes de basear argumentos comerciais em prazos.

## Limitações conhecidas / próximos passos

- Importação só CSV (Excel: salvar como CSV). XLSX foi evitado por vulnerabilidades da biblioteca comum.
- SQLite em instância única; para múltiplas instâncias/alta concorrência, migrar para PostgreSQL.
- Sem recuperação de senha por e-mail (admin redefine); sem MFA.
- Sem campo de texto livre na pesquisa de propósito (risco de identificação).
- Relatório PDF via impressão do navegador; geração server-side pode vir depois.
