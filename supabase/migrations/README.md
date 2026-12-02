# Migrações Supabase

As migrações devem ser revistas e aplicadas por ordem cronológica.

## Fundação da arquitectura nacional (2026-12-02)

- `20261202150000_national_architecture_foundation.sql`: adiciona o catálogo das 21 províncias em `regions` e campos aditivos para situação de vida, validação do cadastro e contagens de filhos. Não reinterpreta valores históricos nem associa igrejas a províncias por inferência.
- `20261202160000_national_roles_and_scope_security.sql`: cria os quatro perfis administrativos oficiais, adiciona permissões específicas e restringe atribuições de funções, leitura de perfis, gestão de províncias e igrejas locais ao âmbito nacional, provincial ou local correcto.

## Estado de validação

As duas migrações foram executadas em conjunto numa transacção de ensaio terminada com `ROLLBACK` no projecto Supabase de destino. A execução validou a sintaxe e as dependências sem persistir alterações.

**Ainda não aplicadas à base de dados de produção.** Antes da aplicação será necessário:
1. Confirmar e testar a atribuição do perfil nacional à conta administrativa correcta.
2. Fazer e verificar um backup.
3. Associar manualmente a igreja local já existente à província correcta.
4. Testar o isolamento nacional, provincial e local com contas distintas.
5. Aplicar as migrações e confirmar o resultado.

Não executar SQL de produção sem rever o projecto e testar as políticas RLS.
