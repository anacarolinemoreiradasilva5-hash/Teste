import { doc, serverTimestamp, writeBatch } from 'firebase/firestore';
import { db, handleFirestoreError, OperationType } from './firebase';
import {
  DEFAULT_CHAT_THEME,
  DEFAULT_UNIVERSE_SETTINGS,
  Universe,
  Character,
  CharacterRelationship,
  CharacterKnowledge,
  UniverseLocation,
  Organization,
  LoreEntry,
  UniverseDocument,
  Campaign,
  CampaignEvent,
  Timeline,
  Memory,
  Conversation,
  ConversationBranch,
  ChatMessage,
} from '../types/rpg';

export const ASSET_TAISO_COVER = '/src/assets/images/universe_taiso_cover_1797542865574.jpg';
export const ASSET_NOIR_COVER = '/src/assets/images/universe_noir_cover_1797542867383.jpg';
export const ASSET_KAEL_AVATAR = '/src/assets/images/char_kael_avatar_1797542865752.jpg';
export const ASSET_LYRA_AVATAR = '/src/assets/images/char_lyra_avatar_1797542866224.jpg';
export const ASSET_REN_AVATAR = '/src/assets/images/char_ren_avatar_1797542866496.jpg';

export async function seedStarterUniverse(uid: string): Promise<string> {
  const universeId = 'univ_taiso_veu';
  const batch = writeBatch(db);
  const path = `users/${uid}/universes/${universeId}`;

  try {
    const universe: Universe = {
      id: universeId,
      ownerId: uid,
      name: 'Crônicas de Taiso: Academia do Véu',
      description:
        'Uma academia arcana suspensa sobre falésias de basalto negro, onde pactos rúnicos, investigações noturnas e disputas entre casas definem o equilíbrio entre o mundo físico e o Véu Violeta.',
      coverImage: ASSET_TAISO_COVER,
      backgroundImage: ASSET_TAISO_COVER,
      genre: 'Fantasia Sombria & Investigação Arcana',
      theme: 'Mistério, lealdade, preço do poder e memória fragmentada',
      visualStyle: 'Obsidiana gótica com runas ametistas',
      language: 'Português (Brasil)',
      setting: 'Arquipélago Flutuante de Taiso — Cidadela Superior e Subterrâneos Rúnicos',
      historicalPeriod: 'Era do Terceiro Eclipse (Ano 907)',
      realismLevel: 'Realismo Dramático com Magia Estruturada',
      originType: 'original',
      originWork: '',
      generalInfo:
        'Na Academia de Taiso, toda magia exige âncora física e registro no Arquivo Central. Manipular o tempo sem licença do Conselho é crime capital.',
      specificRules:
        '1. Magias de alteração temporal deixam vestígios detectáveis por astrolábios.\n2. Nenhum personagem pode saber segredos guardados no Cofre Inferior sem tê-lo visitado em cena.\n3. O personagem do jogador decide livremente suas falas e escolhas.',
    };

    batch.set(doc(db, 'users', uid, 'universes', universeId), {
      ...universe,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    batch.set(doc(db, 'users', uid, 'universes', universeId, 'settings', 'default'), {
      id: 'default',
      ownerId: uid,
      universeId,
      kind: 'universe_settings',
      payload: DEFAULT_UNIVERSE_SETTINGS,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const kael: Character = {
      id: 'char_kael',
      ownerId: uid,
      universeId,
      name: 'Kaelen Veyra',
      displayName: 'Kael',
      avatarUrl: ASSET_KAEL_AVATAR,
      controlType: 'user',
      isFavorite: true,
      visualIdentity: {
        accentColor: '#38BDF8',
        bubbleBg: '#162033',
        bubbleText: '#F0F9FF',
        bubbleBorder: '#0284C7',
        iconName: 'key',
        speechTag: 'Investigador',
        bubbleShape: 'rounded',
      },
      identification: {
        nicknames: 'Chave Cinzenta',
        age: '21 anos',
        species: 'Humano',
        nationality: 'Taiso Central',
        occupation: 'Inquisidor Aprendiz da Torre Norte',
        affiliation: 'Ordem da Chave Ocular',
        currentStatus: 'Ativo na Ala Leste',
        firstAppearance: 'Prólogo — Noite da Aurora Violeta',
      },
      appearance: {
        height: '1,79m',
        build: 'Ágil',
        hair: 'Prateado curto',
        eyes: 'Azul-gelo luminoso',
        scars: 'Cicatriz vertical sob o olho esquerdo',
        attire: 'Sobretudo de obsidiana com gola alta e runas violetas nos punhos',
      },
      personality: {
        dominantTraits: 'Observador, metódico, cético diante de promessas fáceis',
        virtues: 'Fidelidade aos fatos, sangue-frio sob pressão',
        flaws: 'Desconfiança crônica, dificuldade em pedir ajuda',
        motivations: 'Descobrir quem apagou os registros do Quarto Eclipse',
        speechPattern: 'Direto, frases econômicas, perguntas incisivas',
      },
      history: {
        biography: 'Recrutado após sobreviver ao colapso do Observatório Antigo.',
        secrets: 'Carrega uma chave rúnica sem fechadura conhecida.',
        goals: 'Investigar o desaparecimento do Reitor anterior.',
      },
      referenceImages: [ASSET_KAEL_AVATAR],
    };

    const lyra: Character = {
      id: 'char_lyra',
      ownerId: uid,
      universeId,
      name: 'Lyra Noctis',
      displayName: 'Lyra',
      avatarUrl: ASSET_LYRA_AVATAR,
      controlType: 'ai',
      isFavorite: true,
      visualIdentity: {
        accentColor: '#C084FC',
        bubbleBg: '#241436',
        bubbleText: '#FAF5FF',
        bubbleBorder: '#9333EA',
        iconName: 'clock',
        speechTag: 'Cronomante',
        bubbleShape: 'rounded',
      },
      identification: {
        nicknames: 'Guardiã do Astrolábio',
        age: '24 anos',
        species: 'Humana',
        occupation: 'Arquivista Sênior do Acervo Proibido',
        affiliation: 'Arquivo Central de Taiso',
        currentStatus: 'Ativa na Biblioteca das Sombras',
      },
      appearance: {
        height: '1,68m',
        hair: 'Índigo escuro com tranças presas por engrenagens de latão',
        eyes: 'Violeta intenso',
        accessories: 'Óculos redondos de latão e astrolábio rúnico portátil',
      },
      personality: {
        dominantTraits: 'Enigmática, precisa, irônica em momentos críticos',
        virtues: 'Memória enciclopédica, lealdade silenciosa',
        flaws: 'Oculta informações até ter certeza de que pode confiar',
        motivations: 'Impedir que o selo do Subterrâneo seja rompido',
        speechPattern: 'Culta, calma, usa metáforas ligadas a relógios e eclipses',
      },
      history: {
        biography: 'Herdou a guarda do Arquivo Central aos dezenove anos.',
        secrets: 'Sabe que o astrolábio parou exatamente três minutos antes da chegada de Kael.',
        goals: 'Decifrar os manuscritos do Limbo sem alertar o Conselho.',
      },
      referenceImages: [ASSET_LYRA_AVATAR],
    };

    const ren: Character = {
      id: 'char_ren',
      ownerId: uid,
      universeId,
      name: 'Ren Kurogane',
      displayName: 'Ren',
      avatarUrl: ASSET_REN_AVATAR,
      controlType: 'ai',
      isFavorite: false,
      visualIdentity: {
        accentColor: '#F59E0B',
        bubbleBg: '#26151B',
        bubbleText: '#FFFBEB',
        bubbleBorder: '#B45309',
        iconName: 'sword',
        speechTag: 'Lâmina das Sombras',
        bubbleShape: 'sharp',
      },
      identification: {
        age: '23 anos',
        species: 'Humano',
        occupation: 'Capitão da Guarda Noturna',
        affiliation: 'Clube de Duelos de Taiso',
        currentStatus: 'Patrulhando os muros externos',
      },
      appearance: {
        height: '1,83m',
        hair: 'Negro despenteado',
        eyes: 'Cinza-ametista',
        attire: 'Manto escuro com costuras rúnicas e lâmina gravada',
      },
      personality: {
        dominantTraits: 'Estoico, protetor, pragmático',
        virtues: 'Coragem física, cumprimento estrito da palavra',
        flaws: 'Desconfia de magias experimentais',
        speechPattern: 'Curto, firme, sem rodeios',
      },
      history: {
        biography: 'Sobrevivente da fronteira de basalto, atua como sentinela da Academia.',
        secrets: 'Mantém contato com desertores da Ordem Exterior.',
      },
      referenceImages: [ASSET_REN_AVATAR],
    };

    for (const c of [kael, lyra, ren]) {
      batch.set(doc(db, 'users', uid, 'universes', universeId, 'characters', c.id), {
        ...c,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const rel1: CharacterRelationship = {
      id: 'rel_lyra_kael',
      ownerId: uid,
      universeId,
      sourceCharacterId: 'char_lyra',
      targetCharacterId: 'char_kael',
      relationType: 'Aliança Cautelosa',
      history: 'Cruzaram caminhos durante a falha das lanternas da Ala Norte.',
      closeness: 48,
      trust: 42,
      conflicts: 'Lyra suspeita da chave que Kael carrega.',
      knownFeelings: 'Respeito mútuo pela competência investigativa.',
      hiddenInfo: 'Lyra reconheceu o brasão da chave nos arquivos selados.',
      currentState: 'Cooperando sob reserva',
      evolution: 'Início da campanha',
    };

    const rel2: CharacterRelationship = {
      id: 'rel_ren_lyra',
      ownerId: uid,
      universeId,
      sourceCharacterId: 'char_ren',
      targetCharacterId: 'char_lyra',
      relationType: 'Proteção Juramentada',
      history: 'Ren protege o Arquivo Central durante os turnos de eclipse.',
      closeness: 72,
      trust: 80,
      currentState: 'Aliados firmes',
    };

    for (const r of [rel1, rel2]) {
      batch.set(doc(db, 'users', uid, 'universes', universeId, 'relationships', r.id), {
        ...r,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const knowledgeItems: CharacterKnowledge[] = [
      {
        id: 'know_lyra_1',
        ownerId: uid,
        universeId,
        characterId: 'char_lyra',
        category: 'knows',
        fact: 'O Astrolábio do Acervo congelou às 00:07 quando a aurora violeta surgiu.',
        sourceNote: 'Observação direta na biblioteca',
      },
      {
        id: 'know_lyra_2',
        ownerId: uid,
        universeId,
        characterId: 'char_lyra',
        category: 'suspects',
        fact: 'A chave de Kael pertence ao cofre selado sob o Pátio das Runas.',
      },
      {
        id: 'know_ren_1',
        ownerId: uid,
        universeId,
        characterId: 'char_ren',
        category: 'unaware',
        fact: 'Ren não sabe que o Conselho superior planeja fechar o Arquivo Central amanhã.',
      },
    ];

    for (const k of knowledgeItems) {
      batch.set(doc(db, 'users', uid, 'universes', universeId, 'characterKnowledge', k.id), {
        ...k,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const locations: UniverseLocation[] = [
      {
        id: 'loc_biblioteca',
        ownerId: uid,
        universeId,
        name: 'Biblioteca das Sombras (Ala Leste)',
        kind: 'Edifício Acadêmico',
        description: 'Salão abobadado de obsidiana iluminado por lanternas de quartzo violeta e estantes flutuantes.',
        atmosphere: 'Silenciosa, cheiro de pergaminho antigo e ozônio arcano.',
      },
      {
        id: 'loc_ponte_basalto',
        ownerId: uid,
        universeId,
        name: 'Ponte de Basalto Norte',
        kind: 'Passagem',
        description: 'Ponte suspensa que liga o rochedo continental aos portões principais de Taiso.',
        atmosphere: 'Ventos frios vindos do abismo e neblina espessa.',
      },
    ];

    for (const l of locations) {
      batch.set(doc(db, 'users', uid, 'universes', universeId, 'locations', l.id), {
        ...l,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const org: Organization = {
      id: 'org_arquivo',
      ownerId: uid,
      universeId,
      name: 'Arquivo Central de Taiso',
      kind: 'Instituição Acadêmica',
      alignment: 'Neutra / Preservacionista',
      description: 'Órgão responsável por catalogar pactos rúnicos, memórias proibidas e registros temporais.',
      goals: 'Manter o selo do Quarto Eclipse intacto e impedir uso indevido de cronomancia.',
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'organizations', org.id), {
      ...org,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const loreEntries: LoreEntry[] = [
      {
        id: 'lore_veu',
        ownerId: uid,
        universeId,
        title: 'Lei da Âncora Rúnica',
        category: 'Sistemas de poder',
        summary: 'Toda conjuração em Taiso exige um catalisador material gravado.',
        content: 'Sem uma âncora de quartzo ou metal tratado, a energia do Véu se dissipa ou consome a vitalidade do conjurador.',
        keywords: ['runas', 'ancora', 'magia', 'veu'],
        tags: ['sistema-de-poder'],
        classification: 'confirmed_canon',
        importance: 'critical',
        visibleToAI: true,
        validationStatus: 'Aprovado',
      },
      {
        id: 'lore_quarto_eclipse',
        ownerId: uid,
        universeId,
        title: 'O Mistério do Quarto Eclipse',
        category: 'Mistérios',
        summary: 'Há indícios de que uma noite inteira foi removida da memória coletiva há sete anos.',
        content: 'Registros divergentes sugerem que a torre oeste desabou durante um eclipse não catalogado.',
        keywords: ['eclipse', 'memoria', 'torre'],
        tags: ['misterio'],
        classification: 'hypothesis',
        importance: 'high',
        visibleToAI: true,
        validationStatus: 'Hipótese em investigação',
      },
    ];

    for (const lore of loreEntries) {
      batch.set(doc(db, 'users', uid, 'universes', universeId, 'loreEntries', lore.id), {
        ...lore,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    const docOfficial: UniverseDocument = {
      id: 'doc_estatuto',
      ownerId: uid,
      universeId,
      title: 'Estatuto Oficial da Guarda Noturna.md',
      folder: 'Regulamentos Oficiais',
      fileType: 'md',
      extractedContent:
        '# Estatuto da Guarda Noturna de Taiso\n\n1. Após o toque das 00:00, o acesso ao Arquivo Central exige autorização assinada pela Arquivista Sênior.\n2. Portadores de relíquias não catalogadas devem ser escoltados até a Sala de Contenção.',
      tags: ['oficial', 'guarda'],
      linkedCharacterIds: ['char_ren', 'char_lyra'],
      linkedCampaignIds: ['camp_eclipse'],
      priority: 10,
      isOfficialReference: true,
      version: 1,
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'documents', docOfficial.id), {
      ...docOfficial,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const timeline: Timeline = {
      id: 'tl_principal',
      ownerId: uid,
      universeId,
      name: 'Cronologia do Terceiro Eclipse',
      era: 'Ano 907 — Inverno de Basalto',
      description: 'Linha do tempo oficial dos acontecimentos em Taiso.',
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'timelines', timeline.id), {
      ...timeline,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const campaign: Campaign = {
      id: 'camp_eclipse',
      ownerId: uid,
      universeId,
      name: 'Eco do Quarto Eclipse',
      description: 'Investigação sobre a paralisação dos astrolábios e os segredos sob a Biblioteca das Sombras.',
      coverImage: ASSET_TAISO_COVER,
      playerCharacterId: 'char_kael',
      participantIds: ['char_kael', 'char_lyra', 'char_ren'],
      status: 'active',
      currentState: {
        currentLocation: 'Biblioteca das Sombras (Ala Leste)',
        fictionalDate: '14 de Inverno, Ano 907',
        fictionalTime: '00:12',
        fictionalTimezone: 'Horário da Cidadela',
        elapsedTime: '12 minutos desde o alarme',
        presentCharacterIds: ['char_kael', 'char_lyra'],
        characterStatuses: {
          char_kael: 'Ileso, segurando a chave rúnica',
          char_lyra: 'Atenta, examinando o astrolábio congelado',
        },
        pendingThreads: ['Explicar a origem da chave rúnica a Lyra ou ocultá-la'],
        openMysteries: ['Por que o astrolábio parou às 00:07?'],
        lastEventSummary: 'Kael adentrou a Biblioteca das Sombras durante a aurora violeta.',
      },
      particularRules: 'Mantenha o suspense investigativo e nunca antecipe revelações sem pistas.',
      objectives: ['Investigar a anomalia das 00:07', 'Acessar o Cofre Inferior sem alertar o Conselho'],
      arcs: ['Ato I: A Aurora Violeta'],
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'campaigns', campaign.id), {
      ...campaign,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const event1: CampaignEvent = {
      id: 'evt_aurora',
      ownerId: uid,
      universeId,
      campaignId: campaign.id,
      title: 'Despertar da Aurora Violeta',
      description: 'Uma aurora anômala iluminou as torres de Taiso, congelando os astrolábios do Arquivo.',
      eventType: 'major',
      fictionalDate: '14 de Inverno, Ano 907',
      fictionalTime: '00:07',
      locationName: 'Biblioteca das Sombras',
      characterIds: ['char_lyra', 'char_kael'],
      consequences: 'Selo do pátio entrou em estado de alerta silencioso.',
      orderIndex: 1,
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'campaignEvents', event1.id), {
      ...event1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const mem1: Memory = {
      id: 'mem_astrolabio',
      ownerId: uid,
      universeId,
      memoryType: 'campaign',
      title: 'Astrolábio congelado às 00:07',
      content: 'O astrolábio de Lyra parou exatamente três minutos antes de Kael cruzar a porta da Biblioteca das Sombras.',
      fictionalDate: '14 de Inverno, Ano 907',
      locationName: 'Biblioteca das Sombras',
      characterIds: ['char_lyra', 'char_kael'],
      status: 'approved',
      pinned: true,
      locked: true,
      previousVersions: [],
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'memories', mem1.id), {
      ...mem1,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const convId = 'conv_prologo_taiso';
    const branchId = 'branch_main';
    const conversation: Conversation = {
      id: convId,
      ownerId: uid,
      universeId,
      campaignId: campaign.id,
      title: 'Sessão 01 — A Biblioteca das Sombras',
      coverImage: ASSET_TAISO_COVER,
      accentColor: '#8B5CF6',
      leadCharacterId: 'char_kael',
      participantIds: ['char_kael', 'char_lyra', 'char_ren'],
      narrativeMode: 'rpg_narrativo',
      modelOverride: 'gemini-4-hydrogen',
      initialContext: 'Início da investigação noturna logo após a aurora violeta cruzar o céu da Academia.',
      specificRules: 'Respeite estritamente a autonomia de Kael.',
      activeBranchId: branchId,
      themeConfig: DEFAULT_CHAT_THEME,
      aiConfig: {},
    };
    batch.set(doc(db, 'users', uid, 'universes', universeId, 'conversations', convId), {
      ...conversation,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });

    const branch: ConversationBranch = {
      id: branchId,
      ownerId: uid,
      universeId,
      conversationId: convId,
      name: 'Linha Principal',
      forkedSequence: 0,
    };
    batch.set(
      doc(db, 'users', uid, 'universes', universeId, 'conversations', convId, 'branches', branchId),
      {
        ...branch,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }
    );

    const msg1: ChatMessage = {
      id: 'msg_init_1',
      ownerId: uid,
      universeId,
      conversationId: convId,
      branchId,
      sequence: 1,
      roleType: 'narrator',
      speakerName: 'Narrador',
      content:
        'As lanternas de quartzo ao longo das estantes da Biblioteca das Sombras cintilam em um tom violeta incomum. Lá fora, sobre os pináculos de basalto da Academia de Taiso, a aurora noturna ainda pulsa em silêncio — e o ar dentro do salão cheira a ozônio e pergaminho antigo.',
      alternatives: [],
      activeAlternativeIndex: 0,
      pinned: false,
      isImportantEvent: true,
      note: 'Abertura da campanha',
    };

    const msg2: ChatMessage = {
      id: 'msg_init_2',
      ownerId: uid,
      universeId,
      conversationId: convId,
      branchId,
      sequence: 2,
      roleType: 'character',
      speakerId: 'char_lyra',
      speakerName: 'Lyra',
      content:
        'Sem tirar os olhos do astrolábio que gira em falso entre suas mãos, Lyra ajusta os óculos de latão e observa sua chegada pela fresta entre duas estantes altas.\n\n"Você chegou três minutos depois que o tempo parou neste instrumento, investigador," ela diz em voz baixa, quase um sussurro entre os arquivos. "O Conselho ainda não sabe da falha na aurora. Diga-me: o que trouxe você à Ala Leste a esta hora?"',
      alternatives: [],
      activeAlternativeIndex: 0,
      pinned: false,
      isImportantEvent: false,
    };

    for (const m of [msg1, msg2]) {
      batch.set(
        doc(db, 'users', uid, 'universes', universeId, 'conversations', convId, 'messages', m.id),
        {
          ...m,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }
      );
    }

    await batch.commit();
    return universeId;
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
