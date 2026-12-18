export type GeminiModelId =
  | 'gemini-3.5-flash-lite'
  | 'gemini-4-hydrogen'
  | 'gemini-4-neon'
  | 'gemini-4-carbon';

export type AIProviderId = 'gemini' | 'openrouter' | 'groq' | 'other';

export const AI_PROVIDER_CATALOG: Array<{
  id: AIProviderId;
  label: string;
  shortLabel: string;
  description: string;
  secretEnvName: string;
  defaultModelPlaceholder: string;
}> = [
  {
    id: 'gemini',
    label: 'Gemini API',
    shortLabel: 'Gemini API',
    description: 'Motor nativo Gemini com streaming, Pensamento Profundo e geração de cenas.',
    secretEnvName: 'GEMINI_API_KEY',
    defaultModelPlaceholder: 'gemini-4-hydrogen',
  },
  {
    id: 'openrouter',
    label: 'Router (OpenRouter)',
    shortLabel: 'Router',
    description: 'Acesso unificado a dezenas de modelos via OpenRouter no servidor.',
    secretEnvName: 'OPENROUTER_API_KEY',
    defaultModelPlaceholder: 'openai/gpt-4o-mini',
  },
  {
    id: 'groq',
    label: 'Groq',
    shortLabel: 'Groq',
    description: 'Inferência ultrarrápida para modelos Llama e Mixtral via Groq Cloud.',
    secretEnvName: 'GROQ_API_KEY',
    defaultModelPlaceholder: 'llama-3.3-70b-versatile',
  },
  {
    id: 'other',
    label: 'Outras APIs (HTTPS)',
    shortLabel: 'Outras',
    description: 'Endpoint externo compatível com Chat Completions via HTTPS.',
    secretEnvName: 'CUSTOM_AI_API_KEY',
    defaultModelPlaceholder: 'gpt-4o-mini',
  },
];

export type AspectRatioOption = '1:1' | '2:3' | '3:2' | '3:4' | '4:3' | '9:16' | '16:9' | '21:9';

export const ASPECT_RATIO_OPTIONS: AspectRatioOption[] = [
  '1:1',
  '2:3',
  '3:2',
  '3:4',
  '4:3',
  '9:16',
  '16:9',
  '21:9',
];

export const MODEL_CATALOG: Array<{
  id: GeminiModelId;
  label: string;
  shortLabel: string;
  description: string;
  badgeText: string;
}> = [
  {
    id: 'gemini-3.5-flash-lite',
    label: 'Flash Lite (Baixa Latência)',
    shortLabel: 'Rápido',
    description: 'Respostas instantâneas, diálogos ágeis e extração leve de memórias.',
    badgeText: 'Baixa Latência',
  },
  {
    id: 'gemini-4-hydrogen',
    label: 'Gemini 4 Hydrogen (Geral)',
    shortLabel: 'Geral',
    description: 'Equilíbrio ideal entre fluidez narrativa, descrição e continuidade.',
    badgeText: 'Padrão',
  },
  {
    id: 'gemini-4-neon',
    label: 'Gemini 4 Neon (Interativo Complexo)',
    shortLabel: 'Complexo',
    description: 'Interpretação multi-personagem complexa e reviravoltas elaboradas.',
    badgeText: 'Avançado',
  },
  {
    id: 'gemini-4-carbon',
    label: 'Gemini 4 Carbon (Pensamento Profundo)',
    shortLabel: 'Profundo',
    description: 'Raciocínio máximo (Thinking HIGH) para mistérios, regras rígidas e auditoria.',
    badgeText: 'Thinking HIGH',
  },
];

export type NarrativeMode =
  | 'rpg_narrativo'
  | 'interpretacao'
  | 'narrador_onisciente'
  | 'escrita_colaborativa'
  | 'simulacao'
  | 'investigacao'
  | 'personalizado';

export const NARRATIVE_MODE_LABELS: Record<NarrativeMode, { title: string; summary: string }> = {
  rpg_narrativo: {
    title: 'Modo RPG Narrativo',
    summary: 'A IA narra acontecimentos, interpreta NPCs e conduz o mundo; você controla seu personagem.',
  },
  interpretacao: {
    title: 'Modo Interpretação',
    summary: 'A IA assume personagens em foco, priorizando diálogos vivos e reações individuais.',
  },
  narrador_onisciente: {
    title: 'Modo Narrador Onisciente',
    summary: 'A IA narra cenas de múltiplas perspectivas respeitando o cânone e o sigilo.',
  },
  escrita_colaborativa: {
    title: 'Modo Escrita Colaborativa',
    summary: 'Você e a IA constroem capítulos literários em coautoria fluida.',
  },
  simulacao: {
    title: 'Modo Simulação',
    summary: 'A IA administra sistemas, consequências sociais, econômicas e físicas do universo.',
  },
  investigacao: {
    title: 'Modo Investigação',
    summary: 'A IA dosa pistas, mistérios e informações incompletas sem entregar respostas fáceis.',
  },
  personalizado: {
    title: 'Modo Personalizado',
    summary: 'Segue integralmente as instruções manuais definidas pelo usuário.',
  },
};

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  photoURL?: string;
  platformName: string;
  globalTheme: 'obsidian-violet' | 'light-grimoire';
  defaultModel: GeminiModelId;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface PlayerProfile {
  id: string;
  ownerId: string;
  name: string;
  playerAlias?: string;
  playStyle?: string;
  preferences?: string;
  bio?: string;
  accentColor?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Universe {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  coverImage?: string;
  backgroundImage?: string;
  genre: string;
  theme?: string;
  visualStyle?: string;
  language: string;
  setting?: string;
  historicalPeriod?: string;
  realismLevel?: string;
  originType: 'original' | 'adapted';
  originWork?: string;
  generalInfo?: string;
  specificRules?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AIPersonalitySliders {
  personality: string;
  tone: string;
  formality: number; // 0-100
  vocabulary: number; // 0-100
  textualComplexity: number; // 0-100
  literaryStyle: string;
  pacing: number; // 0-100
  descriptionLevel: number; // 0-100
  dramaticIntensity: number; // 0-100
  dialogueFrequency: number; // 0-100
  environmentFrequency: number; // 0-100
  metaphorUsage: number; // 0-100
  figurativeLanguage: number; // 0-100
  realism: number; // 0-100
  creativity: number; // 0-100
  unpredictability: number; // 0-100
  emotionalIntensity: number; // 0-100
  responseLength: 'curta' | 'media' | 'longa' | 'epica';
}

export interface PlayerAutonomyRules {
  forbidSpeech: boolean;
  forbidThoughts: boolean;
  forbidFeelings: boolean;
  forbidIntentions: boolean;
  forbidDecisions: boolean;
  forbidVoluntaryReactions: boolean;
  forbidVoluntaryMovements: boolean;
  forbidUnauthorizedActions: boolean;
  requireOpenEndingForPlayer: boolean;
}

export interface InstructionHierarchyConfig {
  platformDirectives: string;
  narrativeRules: string;
  interpretationRules: string;
  aiLimitations: string;
  forbiddenInfo: string;
  continuityRules: string;
  characterKnowledgeRules: string;
  styleInstructions: string;
  mandatoryFormatting: string;
  desiredBehaviors: string;
  forbiddenBehaviors: string;
}

export interface UniverseSettingsPayload {
  aiProvider?: AIProviderId;
  externalModelId?: string;
  customBaseUrl?: string;
  defaultModel: GeminiModelId;
  defaultNarrativeMode: NarrativeMode;
  continuityCheckBeforeReply: boolean;
  autoProposeMemories: boolean;
  maxContextItems: number;
  sliders: AIPersonalitySliders;
  autonomy: PlayerAutonomyRules;
  instructions: InstructionHierarchyConfig;
}

export interface UniverseSettingDoc {
  id: string;
  ownerId: string;
  universeId: string;
  kind: 'universe_settings' | 'narrative_rules';
  payload: UniverseSettingsPayload;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CharacterControlType = 'ai' | 'user' | 'shared' | 'secondary' | 'temporary';

export interface CharacterVisualIdentity {
  accentColor: string;
  bubbleBg: string;
  bubbleText: string;
  bubbleBorder: string;
  iconName: string;
  speechTag: string;
  bubbleShape: 'rounded' | 'sharp' | 'editorial';
}

export interface Character {
  id: string;
  ownerId: string;
  universeId: string;
  name: string;
  displayName: string;
  avatarUrl?: string;
  controlType: CharacterControlType;
  isFavorite: boolean;
  visualIdentity: CharacterVisualIdentity;
  identification: {
    nicknames?: string;
    age?: string;
    birthDate?: string;
    gender?: string;
    species?: string;
    nationality?: string;
    occupation?: string;
    affiliation?: string;
    role?: string;
    hierarchy?: string;
    currentStatus?: string;
    firstAppearance?: string;
  };
  appearance: {
    height?: string;
    weight?: string;
    build?: string;
    skinTone?: string;
    hair?: string;
    eyes?: string;
    face?: string;
    marks?: string;
    scars?: string;
    attire?: string;
    accessories?: string;
    distinctiveFeatures?: string;
  };
  personality: {
    dominantTraits?: string;
    virtues?: string;
    flaws?: string;
    fears?: string;
    insecurities?: string;
    desires?: string;
    motivations?: string;
    values?: string;
    principles?: string;
    beliefs?: string;
    temperament?: string;
    habits?: string;
    quirks?: string;
    bodyLanguage?: string;
    mannerisms?: string;
    speechPattern?: string;
    socialBehavior?: string;
    conflictBehavior?: string;
  };
  history: {
    biography?: string;
    childhood?: string;
    family?: string;
    education?: string;
    experiences?: string;
    traumas?: string;
    achievements?: string;
    secrets?: string;
    goals?: string;
    importantEvents?: string;
  };
  referenceImages?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CharacterRelationship {
  id: string;
  ownerId: string;
  universeId: string;
  sourceCharacterId: string;
  targetCharacterId: string;
  relationType: string;
  history?: string;
  closeness: number; // 0-100
  trust: number; // 0-100
  conflicts?: string;
  knownFeelings?: string;
  hiddenInfo?: string;
  currentState: string;
  evolution?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type KnowledgeCategory =
  | 'knows'
  | 'believes'
  | 'suspects'
  | 'unaware'
  | 'discovered'
  | 'secret';

export interface CharacterKnowledge {
  id: string;
  ownerId: string;
  universeId: string;
  characterId: string;
  category: KnowledgeCategory;
  fact: string;
  sourceNote?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UniverseLocation {
  id: string;
  ownerId: string;
  universeId: string;
  parentLocationId?: string;
  name: string;
  kind: string;
  description: string;
  atmosphere?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Organization {
  id: string;
  ownerId: string;
  universeId: string;
  name: string;
  kind: string;
  alignment?: string;
  description: string;
  goals?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type LoreClassification =
  | 'confirmed_canon'
  | 'user_established'
  | 'experimental'
  | 'hypothesis'
  | 'plausible_inference'
  | 'unresolved_mystery'
  | 'unknown'
  | 'outdated'
  | 'discarded';

export const LORE_CLASSIFICATION_LABELS: Record<LoreClassification, string> = {
  confirmed_canon: 'Cânone confirmado',
  user_established: 'Estabelecido pelo usuário',
  experimental: 'Informação experimental',
  hypothesis: 'Hipótese',
  plausible_inference: 'Inferência plausível',
  unresolved_mystery: 'Mistério não resolvido',
  unknown: 'Informação desconhecida',
  outdated: 'Informação desatualizada',
  discarded: 'Informação descartada',
};

export interface LoreEntry {
  id: string;
  ownerId: string;
  universeId: string;
  parentId?: string;
  title: string;
  category: string;
  summary: string;
  content: string;
  keywords?: string[];
  tags?: string[];
  classification: LoreClassification;
  importance: 'critical' | 'high' | 'medium' | 'low';
  visibleToAI: boolean;
  validationStatus?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UniverseDocument {
  id: string;
  ownerId: string;
  universeId: string;
  title: string;
  folder: string;
  fileType: string;
  extractedContent: string;
  tags?: string[];
  linkedCharacterIds?: string[];
  linkedCampaignIds?: string[];
  priority: number; // 1-10
  isOfficialReference: boolean;
  version: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface UniverseAttachment {
  id: string;
  ownerId: string;
  universeId: string;
  label: string;
  mimeType: string;
  urlOrData: string;
  aspectRatio?: string;
  targetType: string;
  targetId?: string;
  createdAt?: unknown;
}

export interface UniverseTag {
  id: string;
  ownerId: string;
  universeId: string;
  name: string;
  color: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CampaignCurrentState {
  currentLocation: string;
  fictionalDate: string;
  fictionalTime: string;
  fictionalTimezone: string;
  elapsedTime: string;
  presentCharacterIds: string[];
  characterStatuses: Record<string, string>;
  pendingThreads: string[];
  openMysteries: string[];
  lastEventSummary: string;
}

export interface Campaign {
  id: string;
  ownerId: string;
  universeId: string;
  name: string;
  description: string;
  coverImage?: string;
  playerProfileId?: string;
  playerCharacterId?: string;
  participantIds?: string[];
  status: 'active' | 'paused' | 'completed' | 'archived';
  currentState: CampaignCurrentState;
  particularRules?: string;
  objectives?: string[];
  arcs?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type CampaignEventType =
  | 'major'
  | 'secondary'
  | 'location_change'
  | 'encounter'
  | 'conflict'
  | 'relationship_shift'
  | 'revelation'
  | 'consequence';

export interface CampaignEvent {
  id: string;
  ownerId: string;
  universeId: string;
  campaignId?: string;
  title: string;
  description: string;
  eventType: CampaignEventType;
  fictionalDate: string;
  fictionalTime?: string;
  locationName?: string;
  characterIds?: string[];
  consequences?: string;
  sourceMessageId?: string;
  orderIndex: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Timeline {
  id: string;
  ownerId: string;
  universeId: string;
  name: string;
  era: string;
  description?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MemoryType =
  | 'universe'
  | 'character'
  | 'campaign'
  | 'conversation'
  | 'permanent'
  | 'temporary';

export interface Memory {
  id: string;
  ownerId: string;
  universeId: string;
  memoryType: MemoryType;
  title: string;
  content: string;
  fictionalDate?: string;
  locationName?: string;
  characterIds?: string[];
  consequences?: string;
  status: 'approved' | 'pending_approval' | 'conflict' | 'archived';
  pinned: boolean;
  locked: boolean;
  conflictWithId?: string;
  sourceMessageId?: string;
  previousVersions?: string[];
  createdAt?: unknown;
  updatedAt?: unknown;
}

export type MessageRoleType =
  | 'user'
  | 'narrator'
  | 'character'
  | 'system'
  | 'observation'
  | 'ooc';

export interface RoleBubbleStyle {
  bg: string;
  text: string;
  border: string;
  align: 'left' | 'right' | 'center';
}

export interface ChatThemeConfig {
  mode: 'dark' | 'light' | 'custom';
  primaryColor: string;
  secondaryColor: string;
  accentColor: string;
  backgroundColor: string;
  backgroundImage?: string;
  backgroundOpacity: number; // 0-100
  elementTransparency: number; // 0-100
  bubbleShape: 'rounded' | 'pill-soft' | 'sharp' | 'editorial';
  borderRadiusPx: number;
  messageSpacingPx: number;
  fontSizePx: number;
  fontFamily: 'sans' | 'serif' | 'mono';
  lineHeight: number;
  maxWidthCh: number;
  inputStyle: 'glass' | 'solid' | 'minimal';
  iconStyle: 'outlined' | 'filled';
  indicatorStyle: 'violet-wave' | 'minimal-text';
  roleStyles: Record<MessageRoleType, RoleBubbleStyle>;
}

export interface Conversation {
  id: string;
  ownerId: string;
  universeId: string;
  campaignId?: string;
  title: string;
  coverImage?: string;
  accentColor?: string;
  leadCharacterId?: string;
  participantIds?: string[];
  narrativeMode: NarrativeMode;
  modelOverride?: GeminiModelId;
  initialContext?: string;
  specificRules?: string;
  activeBranchId: string;
  themeConfig: ChatThemeConfig;
  aiConfig: Partial<UniverseSettingsPayload>;
  sessionSummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ConversationBranch {
  id: string;
  ownerId: string;
  universeId: string;
  conversationId: string;
  name: string;
  parentBranchId?: string;
  forkedFromMessageId?: string;
  forkedSequence: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface ChatMessage {
  id: string;
  ownerId: string;
  universeId: string;
  conversationId: string;
  branchId: string;
  sequence: number;
  roleType: MessageRoleType;
  speakerId?: string;
  speakerName: string;
  content: string;
  alternatives?: string[];
  activeAlternativeIndex?: number;
  imageDataUrl?: string;
  imageAspectRatio?: AspectRatioOption;
  pinned: boolean;
  isImportantEvent: boolean;
  note?: string;
  modelUsed?: string;
  thoughtSummary?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AuditLog {
  id: string;
  ownerId: string;
  universeId: string;
  action: string;
  model: string;
  summary: string;
  estimatedTokens: number;
  createdAt?: unknown;
}

export interface BackupSnapshot {
  id: string;
  ownerId: string;
  universeId: string;
  label: string;
  snapshotJson: string;
  entityCount: number;
  createdAt?: unknown;
}

export interface SavedChatTheme {
  id: string;
  ownerId: string;
  name: string;
  mode: 'dark' | 'light' | 'custom';
  config: ChatThemeConfig;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface SavedAIProfile {
  id: string;
  ownerId: string;
  name: string;
  model: GeminiModelId;
  narrativeMode: NarrativeMode;
  config: UniverseSettingsPayload;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const DEFAULT_CHAT_THEME: ChatThemeConfig = {
  mode: 'dark',
  primaryColor: '#8B3DFF',
  secondaryColor: '#1A1432',
  accentColor: '#B48CFF',
  backgroundColor: '#0A0712',
  backgroundImage: '',
  backgroundOpacity: 22,
  elementTransparency: 96,
  bubbleShape: 'rounded',
  borderRadiusPx: 18,
  messageSpacingPx: 14,
  fontSizePx: 15,
  fontFamily: 'sans',
  lineHeight: 1.65,
  maxWidthCh: 74,
  inputStyle: 'glass',
  iconStyle: 'outlined',
  indicatorStyle: 'violet-wave',
  roleStyles: {
    user: { bg: '#8B3DFF', text: '#FFFFFF', border: '#A78BFA', align: 'right' },
    narrator: { bg: '#161226', text: '#F1ECFF', border: '#2E254D', align: 'left' },
    character: { bg: '#1B1530', text: '#F8FAFC', border: '#5B21B6', align: 'left' },
    system: { bg: '#141024', text: '#C4B5FD', border: '#3B2D66', align: 'center' },
    observation: { bg: '#191529', text: '#CBD5E1', border: '#475569', align: 'left' },
    ooc: { bg: '#101B30', text: '#93C5FD', border: '#1E3A8A', align: 'center' },
  },
};

export const DEFAULT_UNIVERSE_SETTINGS: UniverseSettingsPayload = {
  aiProvider: 'gemini',
  externalModelId: '',
  customBaseUrl: '',
  defaultModel: 'gemini-4-hydrogen',
  defaultNarrativeMode: 'rpg_narrativo',
  continuityCheckBeforeReply: true,
  autoProposeMemories: true,
  maxContextItems: 8,
  sliders: {
    personality: 'Narrador literário atento à atmosfera, coerência interna e tensão dramática.',
    tone: 'Envolvente, cinematográfico e preciso',
    formality: 55,
    vocabulary: 65,
    textualComplexity: 60,
    literaryStyle: 'Fantasia sombria contemporânea com ritmo cinematográfico',
    pacing: 55,
    descriptionLevel: 70,
    dramaticIntensity: 68,
    dialogueFrequency: 65,
    environmentFrequency: 60,
    metaphorUsage: 45,
    figurativeLanguage: 40,
    realism: 75,
    creativity: 68,
    unpredictability: 45,
    emotionalIntensity: 65,
    responseLength: 'media',
  },
  autonomy: {
    forbidSpeech: true,
    forbidThoughts: true,
    forbidFeelings: true,
    forbidIntentions: true,
    forbidDecisions: true,
    forbidVoluntaryReactions: true,
    forbidVoluntaryMovements: true,
    forbidUnauthorizedActions: true,
    requireOpenEndingForPlayer: true,
  },
  instructions: {
    platformDirectives: 'Mantenha imersão narrativa consistente e respeite rigorosamente o isolamento do universo ativo.',
    narrativeRules: 'Descreva o mundo, consequências físicas inevitáveis e reações dos NPCs de forma viva.',
    interpretationRules: 'Cada personagem controlado pela IA deve falar e agir apenas com base no que conhece.',
    aiLimitations: 'Nunca invente fatos que contradigam o cânone confirmado ou documentos oficiais.',
    forbiddenInfo: 'Não utilize eventos de outros universos nem misture informações OOC dentro da interpretação.',
    continuityRules: 'Verifique localização atual, hora ficcional, ferimentos, objetos e estado das relações antes de responder.',
    characterKnowledgeRules: 'Respeite a matriz de conhecimento individual (sabe, suspeita, desconhece, segredo).',
    styleInstructions: 'Use parágrafos claros, diálogos bem marcados e descrições sensoriais.',
    mandatoryFormatting: 'Diferencie falas de personagens da narração ambiental.',
    desiredBehaviors: 'Encerre cada turno em um ponto natural de decisão para o jogador.',
    forbiddenBehaviors: 'Nunca controle falas, pensamentos, decisões ou movimentos voluntários do personagem do usuário.',
  },
};
