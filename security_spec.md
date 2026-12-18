# Especificação de Segurança Firestore — Nyxis Chronicles

## 1. Invariantes de Dados

1. **Isolamento por Usuário**: Nenhum usuário autenticado pode ler, listar, criar, alterar ou excluir qualquer documento fora do seu próprio prefixo `/users/{request.auth.uid}/...` com `request.auth.token.email_verified == true`.
2. **Isolamento Estrito por Universo**: Todo documento em subcoleções de `/users/{userId}/universes/{universeId}/...` deve possuir `ownerId == userId` e `universeId == universeId` exatamente iguais ao caminho, além de exigir existência do universo pai pertencente ao mesmo usuário.
3. **Imutabilidade de Identidade e Tempo**: `ownerId`, `universeId`, `conversationId` (em mensagens/ramificações) e `createdAt` são imutáveis após a criação; `createdAt` e `updatedAt` são validados via `request.time`.
4. **Higiene de Chaves e Limites Volumétricos**: Todos os IDs seguem `^[a-zA-Z0-9_\-]+$` com no máximo 128 caracteres; toda string e array possui limite explícito de tamanho para evitar ataques de exaustão ("Denial of Wallet").

## 2. Payloads "Dirty Dozen" (Devem Retornar PERMISSION_DENIED)

1. **Leitura sem autenticação** em `/users/userA/universes/univ1`.
2. **Email não verificado** (`email_verified: false`) tentando criar universo em `/users/userA/universes/univ1`.
3. **Spoofing de UID** (`userB` tentando gravar em `/users/userA/universes/univ1` ou com `ownerId: "userA"`).
4. **Vazamento entre Universos** (gravar personagem em `/users/userA/universes/univ1/characters/char1` com `universeId: "univ2"`).
5. **Shadow Update / Campo Fantasma** (enviar `isAdmin: true` ou `secretPrivilege: 1` ao atualizar um `Universe`).
6. **ID Poisoning** (documento com ID contendo espaços ou >128 caracteres em `/users/userA/universes/bad id!`).
7. **Falsificação de Timestamp** (enviar `createdAt` retroativo em vez de `serverTimestamp()` / `request.time`).
8. **Mutação de Campo Imutável** (alterar `ownerId` ou `universeId` em um `update` de `Memory`).
9. **Estouro Volumétrico** (enviar `content` > 32.000 bytes em `Message` ou lista > 50 itens).
10. **Leitura Cruzada de PII** (`userB` tentando `get` em `/users/userA` para ler `email`).
11. **Listagem Global Sem Escopo** (`userB` tentando `list` em `/users/userA/universes`).
12. **Órfão em Subcoleção** (tentar criar mensagem em conversa/universo inexistente).
