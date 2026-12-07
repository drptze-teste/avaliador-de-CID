# Firebase / GitHub — Benesse NR-1

Projeto **totalmente separado** do CRM. Não compartilha projeto Firebase, banco, usuários nem segredos com ele.

## Estado atual
- Persistência: **SQLite** (`DATABASE_PATH`). Funciona em máquina/VM/Cloud Run com disco persistente.
- Os arquivos `firebase.json`, `firestore.rules` (nega tudo ao navegador), `apphosting.yaml` e `.github/workflows/ci.yml` são o esqueleto.
- **Não conectar o App Hosting ainda**: disco efêmero apagaria o banco.

## Para ligar no Firebase (ordem)
1. Criar um projeto Firebase novo (ex.: `benesse-nr1`), região `southamerica-east1`; trocar o id em `.firebaserc`.
2. Migrar a camada de dados de SQLite para Firestore via Admin SDK (servidor), mantendo hash de códigos, anonimato das respostas e k-anonimato no servidor. Regras do Firestore ficam em "negar tudo".
3. Criar os segredos: `NR1_APP_SECRET`, `NR1_ADMIN_EMAIL`, `NR1_ADMIN_PASSWORD`, `NR1_GEMINI_API_KEY` (`firebase apphosting:secrets:set ... --project <id>`). Nunca em texto no YAML.
4. Conectar o App Hosting a este repositório; deploy automático no push para `main`.
5. Backup/exportação agendada do Firestore e base legal LGPD definida antes de usar dados reais.

## Pendências de segurança
Recuperação de senha e MFA ainda não existem.
