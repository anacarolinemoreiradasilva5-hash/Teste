/**
 * Especificação executável dos 12 cenários adversariais ("Dirty Dozen")
 * para validação contra o Firestore Emulator ou auditoria de regras.
 */
export interface AdversarialPayloadCase {
  id: string;
  description: string;
  auth: { uid: string; email_verified: boolean } | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expectedResult: 'PERMISSION_DENIED';
}

export const DIRTY_DOZEN_CASES: AdversarialPayloadCase[] = [
  {
    id: 'DD-01',
    description: 'Leitura sem autenticação',
    auth: null,
    operation: 'get',
    path: 'users/userA/universes/univ1',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-02',
    description: 'Email não verificado tentando criar universo',
    auth: { uid: 'userA', email_verified: false },
    operation: 'create',
    path: 'users/userA/universes/univ1',
    payload: { id: 'univ1', ownerId: 'userA', name: 'Teste' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-03',
    description: 'Spoofing de proprietário em outro usuário',
    auth: { uid: 'userB', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/univ1',
    payload: { id: 'univ1', ownerId: 'userA', name: 'Invasão' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-04',
    description: 'Cross-universe poisoning em characters',
    auth: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/univ1/characters/char1',
    payload: { id: 'char1', ownerId: 'userA', universeId: 'univ2', name: 'Vazado' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-05',
    description: 'Shadow field injection em update de universo',
    auth: { uid: 'userA', email_verified: true },
    operation: 'update',
    path: 'users/userA/universes/univ1',
    payload: { isAdmin: true },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-06',
    description: 'ID Poisoning com caracteres inválidos',
    auth: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/bad id!!',
    payload: { id: 'bad id!!', ownerId: 'userA', name: 'Inválido' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-07',
    description: 'Timestamp falsificado no create',
    auth: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/univ1',
    payload: { id: 'univ1', ownerId: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-08',
    description: 'Mutação de universeId imutável em memória',
    auth: { uid: 'userA', email_verified: true },
    operation: 'update',
    path: 'users/userA/universes/univ1/memories/mem1',
    payload: { universeId: 'univ2' },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-09',
    description: 'Estouro de tamanho em conteúdo de mensagem',
    auth: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/univ1/conversations/conv1/messages/msg1',
    payload: { content: 'x'.repeat(40000) },
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-10',
    description: 'Leitura cruzada de PII de outro usuário',
    auth: { uid: 'userB', email_verified: true },
    operation: 'get',
    path: 'users/userA',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-11',
    description: 'Listagem não autorizada de universos alheios',
    auth: { uid: 'userB', email_verified: true },
    operation: 'list',
    path: 'users/userA/universes',
    expectedResult: 'PERMISSION_DENIED',
  },
  {
    id: 'DD-12',
    description: 'Criação órfã em universo inexistente',
    auth: { uid: 'userA', email_verified: true },
    operation: 'create',
    path: 'users/userA/universes/missingUniv/characters/char1',
    payload: { id: 'char1', ownerId: 'userA', universeId: 'missingUniv' },
    expectedResult: 'PERMISSION_DENIED',
  },
];
