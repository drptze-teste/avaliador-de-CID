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

## Instrumento de avaliação — ponto que exige a psicóloga parceira

O motor é **agnóstico ao questionário**: dimensões, itens, polaridade e pontos de corte são dados versionados (Instrumentos → JSON). O instrumento que acompanha o sistema é um **rascunho original (30 itens, 10 dimensões, escala de concordância de 5 pontos)** com **pontos de corte provisórios**; não é validado psicometricamente. Antes de uso em laudos, o(a) psicólogo(a) deve: revisar redação e cobertura frente ao Guia do MTE, definir pontos de corte, e marcar como **validado** (a assinatura de um laudo com instrumento em rascunho exige confirmação explícita de responsabilidade).

Alternativas a considerar (pesquisa inicial, a confirmar com a profissional):

- **COPSOQ III** — licença permite uso comercial seguindo as diretrizes da rede ([copsoq-network.org](https://copsoq-network.org/guidelines)); há validações brasileiras preliminares (tese USF, 2020; dissertação Lusófona, 2024) que indicam estrutura de 7 fatores, diferente da original. Adaptações devem ser coordenadas com a rede.
- **HSE Management Standards / HSE-IT (35 itens)** — referência britânica amplamente citada em materiais de consultorias, mas **não encontrei validação brasileira publicada**.
- **Modelo próprio** — viável (o MTE informa que o uso de questionários não é obrigatório e que a organização define a metodologia), desde que documentado e validado.

## Pontos regulatórios em aberto (confirmar com SST/jurídico)

- A inclusão dos riscos psicossociais no GRO/PGR vem da Portaria MTE 1.419/2024; o CFP sustenta que a avaliação psicológica é privativa de psicólogos (Resolução CFP 14/2023), enquanto o FAQ do MTE (maio/2026) não define categoria profissional específica. A decisão de ter psicóloga responsável é prudente, mas a posição dos órgãos pode evoluir.
- Há relatos de suspensão temporária de penalidades por decisão do STF em 2026; **verifique o estado atual** antes de basear argumentos comerciais em prazos.

## Limitações conhecidas / próximos passos

- Importação só CSV (Excel: salvar como CSV). XLSX foi evitado por vulnerabilidades da biblioteca comum.
- SQLite em instância única; para múltiplas instâncias/alta concorrência, migrar para PostgreSQL.
- Sem recuperação de senha por e-mail (admin redefine); sem MFA.
- Sem campo de texto livre na pesquisa de propósito (risco de identificação).
- Relatório PDF via impressão do navegador; geração server-side pode vir depois.
