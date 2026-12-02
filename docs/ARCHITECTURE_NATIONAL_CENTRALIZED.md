# FFPMU Angola — arquitectura nacional centralizada

**Estado:** decisão arquitectónica aprovada para implementação  
**Base de trabalho:** `feature/modulo-membros-inicial`  
**Branch de evolução:** `feat/sistema-nacional-centralizado`

## 1. Objectivo

Evoluir a aplicação existente para um sistema nacional integrado, com uma única base PostgreSQL/Supabase e autorização por função e âmbito. Não criar uma aplicação paralela nem substituir a base de dados actual.

## 2. Hierarquia oficial

```text
SECRETARIA NACIONAL
└── SECRETARIAS PROVINCIAIS (21 províncias)
    └── IGREJAS LOCAIS
        └── MEMBROS
```

Não existe nível de departamento provincial. A província é apenas uma divisão territorial que agrupa igrejas locais.

## 3. Reutilização do modelo actual

| Entidade existente | Utilização aprovada |
|---|---|
| `churches` | Entidade institucional nacional FFPMU Angola |
| `regions` | Catálogo das 21 províncias |
| `branches` | Igrejas locais |
| `members` | Cadastro central de membros |
| `departments` com `branch_id IS NULL` | Departamentos nacionais |
| `departments` com `branch_id IS NOT NULL` | Departamentos de igrejas locais |
| `profiles`, `roles`, `permissions`, `role_assignments` | Identidades, perfis, permissões e âmbito |
| `public_content_items` | Notícias, comunicados e itens de biblioteca já suportados |

A tabela `communities` e os campos relacionados são legado. Não eliminar nem migrar automaticamente enquanto existirem referências de aplicação, políticas ou dados. Deixar de a apresentar como nível oficial.

## 4. Âmbito dos perfis

Perfis definidos pelo documento oficial:

1. Administrador nacional — configurações gerais e gestão de acesso.
2. Secretário nacional — leitura e gestão nacional.
3. Secretário provincial — apenas a província atribuída.
4. Secretário local — apenas a igreja atribuída.
5. Visitante público — sem conta administrativa; apenas conteúdo público e submissão de cadastro.

A autorização deve ser aplicada no servidor e por RLS. A interface esconder menus não constitui controlo de segurança.

**Regra crítica:** corrigir a função de autorização por âmbito que actualmente permite bypass global através da permissão `roles.manage`. A gestão de utilizadores não deve, por si só, conceder leitura ou alteração de todos os registos. Cada permissão operacional deve validar explicitamente o âmbito da atribuição.

O utilizador actualmente associado a uma igreja local não será convertido automaticamente em administrador nacional. A atribuição actual deve ser preservada até à confirmação e configuração explícita do perfil.

## 5. Dados de membros

Preservar os campos históricos e separar conceitos:

- Categoria oficial: Solteiro, Primeira geração, Segunda geração, Abençoado.
- Estado civil: Casado / Não casado.
- Situação de vida: Activo / Falecido.
- Estado de validação: Novo cadastro, Aguardando verificação local, Em acompanhamento provincial, Validado, Necessita de correcção, Rejeitado.

Não reinterpretar automaticamente valores antigos de `status`, `category` ou `civil_status`. Fazer relatório de compatibilidade e correcção assistida antes de impor restrições a dados existentes.

Os filhos indicados no formulário são contagens familiares agregadas, não novos registos de membros. O número de filhos não casados é calculado por total menos filhos casados, com validação para impedir valores negativos.

Registos pendentes devem ser apresentados separadamente e não integrar os totais oficiais validados.

## 6. Províncias e igrejas existentes

O catálogo das 21 províncias é criado em `regions`. Igrejas locais permanecem em `branches` e devem receber a associação provincial correcta.

A igreja local já existente está sem província atribuída. Não atribuir uma província por inferência; a Secretaria Nacional deverá seleccioná-la antes de activar os relatórios territoriais.

## 7. Departamentos

Só existem dois âmbitos: nacional e local. A ausência de `branch_id` representa âmbito nacional; a presença de `branch_id` representa uma igreja local. Não criar departamentos provinciais.

Os níveis Chombo e os seus critérios permanecem configuráveis e inicialmente sem valores inventados.

## 8. Portal público

O visitante não pode consultar dados pessoais de membros. A submissão pública deve ocorrer por operação de servidor/RPC controlada, com validação, prevenção de duplicados e estado inicial pendente. A leitura pública fica limitada a conteúdos explicitamente publicados e autorizados.

## 9. Módulos fora da navegação oficial

Retirar da navegação principal os módulos legados de cultos, eventos, escalas, presenças, visitantes/acompanhamento, ministérios e finanças. Esta alteração de navegação não autoriza apagar tabelas ou registos históricos.

## 10. Ordem de execução e critérios de conclusão

1. Inventário e cópia de segurança.
2. Catálogo de províncias e atribuição manual das igrejas locais.
3. Perfis, âmbito e correcção RLS, incluindo testes cruzados entre províncias e igrejas.
4. Formulário público e fluxo de validação.
5. Cadastro, situação de vida, família e Chombo.
6. Departamentos nacionais/locais.
7. Dashboard, estatísticas e relatórios baseados apenas em dados validados.
8. Mapa das 21 províncias, mostrando zero quando não houver registos.
9. Notícias, biblioteca e catálogo musical.
10. Auditoria, segurança, backups, testes e publicação.

Nenhuma alteração de produção deve ser aplicada sem revisão da migração, backup verificado e testes de permissões.
