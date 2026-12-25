/**
 * Lightweight in-memory localization driven exclusively by ytgame.system.getLanguage().
 * Never reads navigator.language and never persists language into cloud saves.
 */

export interface LocalizedStrings {
  loadingTitle: string;
  loadingAssets: string;
  loadingError: string;
  retry: string;
  playDecks: string;
  careerBtn: string;
  dailyBtn: string;
  communityBtn: string;
  coopBtn: string;
  paintShopBtn: string;
  editorBtn: string;
  badgesBtn: string;
  movesLabel: string;
  parLabel: string;
  rewindLabel: string;
  resetLabel: string;
  levelsLabel: string;
  hintBtn: string;
  hintLoading: string;
  adUnavailable: string;
  audioMutedByYt: string;
  sfxOn: string;
  sfxOff: string;
  audioYtOff: string;
  replayBtn: string;
  nextLevelBtn: string;
  overtimeRewardBtn: string;
  extraMovesRewardBtn: string;
  overtimeGranted: string;
  extraMovesGranted: string;
  hintNoSolution: string;
  hintMovePrefix: string;
  dirRight: string;
  dirLeft: string;
  dirDown: string;
  dirUp: string;
  vehicleHero: string;
  vehicleCar: string;
  vehicleTruck: string;
}

const EN: LocalizedStrings = {
  loadingTitle: 'QUANTUM VALET GARAGE',
  loadingAssets: 'Loading garage decks & 3D vehicles...',
  loadingError: 'Could not load game assets. Please retry.',
  retry: 'RETRY',
  playDecks: 'PLAY 64 DECKS',
  careerBtn: '★ CAREER CAMPAIGN',
  dailyBtn: 'DAILY CHALLENGE',
  communityBtn: 'COMMUNITY HUB',
  coopBtn: 'CO-OP 2P',
  paintShopBtn: 'PAINT SHOP',
  editorBtn: 'LEVEL EDITOR',
  badgesBtn: 'BADGES',
  movesLabel: 'MOVES',
  parLabel: 'PAR',
  rewindLabel: '↺ REWIND',
  resetLabel: 'RESET',
  levelsLabel: 'LEVELS',
  hintBtn: '🎬 HINT',
  hintLoading: 'AD...',
  adUnavailable: 'Ad unavailable right now — try again shortly.',
  audioMutedByYt: 'Audio is muted in YouTube settings.',
  sfxOn: 'SFX ON',
  sfxOff: 'SFX OFF',
  audioYtOff: 'YT MUTED',
  replayBtn: 'REPLAY',
  nextLevelBtn: 'NEXT LEVEL',
  overtimeRewardBtn: '🎬 +30s OVERTIME',
  extraMovesRewardBtn: '🎬 +3 MOVES',
  overtimeGranted: '⏱ +30s OVERTIME GRANTED!',
  extraMovesGranted: '+3 EXTRA MOVES GRANTED!',
  hintNoSolution: 'No quick hint available — try rewinding a move!',
  hintMovePrefix: 'HINT:',
  dirRight: 'RIGHT →',
  dirLeft: 'LEFT ←',
  dirDown: 'DOWN ↓',
  dirUp: 'UP ↑',
  vehicleHero: 'Red Car',
  vehicleCar: 'Car',
  vehicleTruck: 'Truck',
};

const LOCALE_TABLE: Record<string, Partial<LocalizedStrings>> = {
  en: EN,
  es: {
    loadingAssets: 'Cargando niveles y vehículos 3D...',
    loadingError: 'No se pudieron cargar los recursos. Reintenta.',
    retry: 'REINTENTAR',
    playDecks: 'JUGAR 64 NIVELES',
    careerBtn: '★ CAMPAÑA VIP',
    dailyBtn: 'RETO DIARIO',
    communityBtn: 'COMUNIDAD',
    coopBtn: 'COOP 2J',
    paintShopBtn: 'TALLER PINTURA',
    editorBtn: 'EDITOR',
    badgesBtn: 'TROFEOS',
    movesLabel: 'MOVS',
    parLabel: 'PAR',
    rewindLabel: '↺ DESHACER',
    resetLabel: 'REINICIAR',
    levelsLabel: 'NIVELES',
    hintBtn: '🎬 PISTA',
    adUnavailable: 'Anuncio no disponible ahora — inténtalo luego.',
    audioMutedByYt: 'El audio está silenciado en YouTube.',
    sfxOn: 'AUDIO SÍ',
    sfxOff: 'AUDIO NO',
    audioYtOff: 'YT MUDO',
    replayBtn: 'REPETIR',
    nextLevelBtn: 'SIGUIENTE',
    overtimeRewardBtn: '🎬 +30s EXTRA',
    extraMovesRewardBtn: '🎬 +3 MOVS',
    overtimeGranted: '⏱ ¡+30s EXTRA OBTENIDOS!',
    extraMovesGranted: '¡+3 MOVIMIENTOS EXTRA!',
    hintMovePrefix: 'PISTA:',
    dirRight: 'DERECHA →',
    dirLeft: 'IZQUIERDA ←',
    dirDown: 'ABAJO ↓',
    dirUp: 'ARRIBA ↑',
    vehicleHero: 'Coche Rojo',
    vehicleCar: 'Coche',
    vehicleTruck: 'Camión',
  },
  pt: {
    loadingAssets: 'Carregando garagem e veículos 3D...',
    loadingError: 'Erro ao carregar recursos. Tente novamente.',
    retry: 'TENTAR DE NOVO',
    playDecks: 'JOGAR 64 FASES',
    careerBtn: '★ CARREIRA VIP',
    dailyBtn: 'DESAFIO DIÁRIO',
    communityBtn: 'COMUNIDADE',
    coopBtn: 'COOP 2J',
    paintShopBtn: 'PINTURA',
    editorBtn: 'EDITOR',
    badgesBtn: 'TROFÉUS',
    movesLabel: 'JOGADAS',
    parLabel: 'PAR',
    rewindLabel: '↺ VOLTAR',
    resetLabel: 'REINICIAR',
    levelsLabel: 'FASES',
    hintBtn: '🎬 DICA',
    adUnavailable: 'Anúncio indisponível agora — tente em instantes.',
    audioMutedByYt: 'O áudio está silenciado no YouTube.',
    sfxOn: 'SOM LIG',
    sfxOff: 'SOM DESL',
    audioYtOff: 'YT MUDO',
    replayBtn: 'REPETIR',
    nextLevelBtn: 'PRÓXIMA',
    overtimeRewardBtn: '🎬 +30s EXTRA',
    extraMovesRewardBtn: '🎬 +3 JOGADAS',
    overtimeGranted: '⏱ +30s EXTRAS LIBERADOS!',
    extraMovesGranted: '+3 JOGADAS EXTRAS LIBERADAS!',
    hintMovePrefix: 'DICA:',
    dirRight: 'DIREITA →',
    dirLeft: 'ESQUERDA ←',
    dirDown: 'BAIXO ↓',
    dirUp: 'CIMA ↑',
    vehicleHero: 'Carro Vermelho',
    vehicleCar: 'Carro',
    vehicleTruck: 'Caminhão',
  },
  fr: {
    loadingAssets: 'Chargement du garage et des véhicules 3D...',
    loadingError: 'Impossible de charger les ressources. Réessayez.',
    retry: 'RÉESSAYER',
    playDecks: 'JOUER (64 NIVEAUX)',
    careerBtn: '★ CARRIÈRE VIP',
    dailyBtn: 'DÉFI DU JOUR',
    communityBtn: 'COMMUNAUTÉ',
    coopBtn: 'COOP 2J',
    paintShopBtn: 'PEINTURE',
    editorBtn: 'ÉDITEUR',
    badgesBtn: 'TROPHÉES',
    movesLabel: 'COUPS',
    parLabel: 'PAR',
    rewindLabel: '↺ RETOUR',
    resetLabel: 'RESET',
    levelsLabel: 'NIVEAUX',
    hintBtn: '🎬 INDICE',
    adUnavailable: 'Publicité indisponible pour le moment.',
    audioMutedByYt: 'Audio coupé dans les paramètres YouTube.',
    sfxOn: 'SON ON',
    sfxOff: 'SON OFF',
    audioYtOff: 'YT MUET',
    replayBtn: 'REJOUER',
    nextLevelBtn: 'SUIVANT',
    overtimeRewardBtn: '🎬 +30s BONUS',
    extraMovesRewardBtn: '🎬 +3 COUPS',
    overtimeGranted: '⏱ +30s ACCORDÉES !',
    extraMovesGranted: '+3 COUPS ACCORDÉS !',
    hintMovePrefix: 'INDICE :',
    dirRight: 'DROITE →',
    dirLeft: 'GAUCHE ←',
    dirDown: 'BAS ↓',
    dirUp: 'HAUT ↑',
    vehicleHero: 'Voiture Rouge',
    vehicleCar: 'Voiture',
    vehicleTruck: 'Camion',
  },
  de: {
    loadingAssets: 'Garage und 3D-Fahrzeuge werden geladen...',
    loadingError: 'Dateien konnten nicht geladen werden. Erneut versuchen.',
    retry: 'ERNEUT',
    playDecks: '64 LEVEL SPIELEN',
    careerBtn: '★ VIP-KARRIERE',
    dailyBtn: 'TAGES-CHALLENGE',
    communityBtn: 'COMMUNITY',
    coopBtn: 'KOOP 2S',
    paintShopBtn: 'LACKIERUNG',
    editorBtn: 'EDITOR',
    badgesBtn: 'TROPHÄEN',
    movesLabel: 'ZÜGE',
    parLabel: 'PAR',
    rewindLabel: '↺ ZURÜCK',
    resetLabel: 'RESET',
    levelsLabel: 'LEVEL',
    hintBtn: '🎬 TIPP',
    adUnavailable: 'Werbung derzeit nicht verfügbar.',
    audioMutedByYt: 'Audio in den YouTube-Einstellungen stumm.',
    sfxOn: 'TON AN',
    sfxOff: 'TON AUS',
    audioYtOff: 'YT STUMM',
    replayBtn: 'NOCHMAL',
    nextLevelBtn: 'WEITER',
    overtimeRewardBtn: '🎬 +30s ZEIT',
    extraMovesRewardBtn: '🎬 +3 ZÜGE',
    overtimeGranted: '⏱ +30s ERHALTEN!',
    extraMovesGranted: '+3 EXTRA-ZÜGE ERHALTEN!',
    hintMovePrefix: 'TIPP:',
    dirRight: 'RECHTS →',
    dirLeft: 'LINKS ←',
    dirDown: 'UNTEN ↓',
    dirUp: 'OBEN ↑',
    vehicleHero: 'Rotes Auto',
    vehicleCar: 'Auto',
    vehicleTruck: 'LKW',
  },
  ja: {
    loadingAssets: 'ガレージと3D車両を読み込み中...',
    loadingError: 'アセットを読み込めませんでした。再試行してください。',
    retry: '再試行',
    playDecks: '64ステージをプレイ',
    careerBtn: '★ キャリア',
    dailyBtn: 'デイリー',
    communityBtn: 'コミュニティ',
    coopBtn: '2P協力',
    paintShopBtn: 'ペイント',
    editorBtn: 'エディター',
    badgesBtn: 'トロフィー',
    movesLabel: '手数',
    parLabel: 'PAR',
    rewindLabel: '↺ 戻す',
    resetLabel: 'リセット',
    levelsLabel: 'ステージ',
    hintBtn: '🎬 ヒント',
    adUnavailable: '現在広告を利用できません。',
    audioMutedByYt: 'YouTube設定で音声がオフです。',
    sfxOn: '音 ON',
    sfxOff: '音 OFF',
    audioYtOff: 'YT 消音',
    replayBtn: 'リプレイ',
    nextLevelBtn: '次へ',
    overtimeRewardBtn: '🎬 +30秒延長',
    extraMovesRewardBtn: '🎬 +3手追加',
    overtimeGranted: '⏱ +30秒延長しました！',
    extraMovesGranted: '+3手追加されました！',
    hintMovePrefix: 'ヒント:',
    dirRight: '右 →',
    dirLeft: '左 ←',
    dirDown: '下 ↓',
    dirUp: '上 ↑',
    vehicleHero: '赤い車',
    vehicleCar: '車',
    vehicleTruck: 'トラック',
  },
  ko: {
    loadingAssets: '차고와 3D 차량 불러오는 중...',
    loadingError: '리소스를 불러오지 못했습니다. 다시 시도하세요.',
    retry: '다시 시도',
    playDecks: '64 스테이지 플레이',
    careerBtn: '★ 커리어',
    dailyBtn: '일일 챌린지',
    communityBtn: '커뮤니티',
    coopBtn: '2P 협동',
    paintShopBtn: '도색 샵',
    editorBtn: '에디터',
    badgesBtn: '트로피',
    movesLabel: '이동',
    parLabel: 'PAR',
    rewindLabel: '↺ 되돌리기',
    resetLabel: '초기화',
    levelsLabel: '스테이지',
    hintBtn: '🎬 힌트',
    adUnavailable: '지금은 광고를 사용할 수 없습니다.',
    audioMutedByYt: 'YouTube 설정에서 오디오가 꺼져 있습니다.',
    sfxOn: '소리 ON',
    sfxOff: '소리 OFF',
    audioYtOff: 'YT 음소거',
    replayBtn: '다시하기',
    nextLevelBtn: '다음',
    overtimeRewardBtn: '🎬 +30초 추가',
    extraMovesRewardBtn: '🎬 +3회 추가',
    overtimeGranted: '⏱ +30초 추가됨!',
    extraMovesGranted: '+3회 이동 추가됨!',
    hintMovePrefix: '힌트:',
    dirRight: '오른쪽 →',
    dirLeft: '왼쪽 ←',
    dirDown: '아래 ↓',
    dirUp: '위 ↑',
    vehicleHero: '빨간 차',
    vehicleCar: '차',
    vehicleTruck: '트럭',
  },
  zh: {
    loadingAssets: '正在加载车库与3D车辆...',
    loadingError: '资源加载失败，请重试。',
    retry: '重试',
    playDecks: '开始64关',
    careerBtn: '★ 生涯模式',
    dailyBtn: '每日挑战',
    communityBtn: '社区中心',
    coopBtn: '双人合作',
    paintShopBtn: '喷漆工坊',
    editorBtn: '关卡编辑',
    badgesBtn: '奖杯',
    movesLabel: '步数',
    parLabel: '标准',
    rewindLabel: '↺ 撤回',
    resetLabel: '重置',
    levelsLabel: '关卡',
    hintBtn: '🎬 提示',
    adUnavailable: '暂时无法加载广告，请稍后再试。',
    audioMutedByYt: 'YouTube 设置中已静音。',
    sfxOn: '音效开',
    sfxOff: '音效关',
    audioYtOff: 'YT静音',
    replayBtn: '重玩',
    nextLevelBtn: '下一关',
    overtimeRewardBtn: '🎬 +30秒加时',
    extraMovesRewardBtn: '🎬 +3步机会',
    overtimeGranted: '⏱ 已获得 +30秒加时！',
    extraMovesGranted: '已获得 +3步机会！',
    hintMovePrefix: '提示:',
    dirRight: '向右 →',
    dirLeft: '向左 ←',
    dirDown: '向下 ↓',
    dirUp: '向上 ↑',
    vehicleHero: '红车',
    vehicleCar: '汽车',
    vehicleTruck: '卡车',
  },
  hi: {
    loadingAssets: 'गैराज और 3D गाड़ियाँ लोड हो रही हैं...',
    loadingError: 'गेम एसेट लोड नहीं हो सके। कृपया पुनः प्रयास करें।',
    retry: 'पुनः प्रयास करें',
    playDecks: '64 डेक खेलें',
    careerBtn: '★ करियर अभियान',
    dailyBtn: 'दैनिक चुनौती',
    communityBtn: 'कम्युनिटी हब',
    coopBtn: 'को-ऑप 2P',
    paintShopBtn: 'पेंट शॉप',
    editorBtn: 'एडिटर',
    badgesBtn: 'ट्रॉफियाँ',
    movesLabel: 'चालें',
    parLabel: 'PAR',
    rewindLabel: '↺ वापस',
    resetLabel: 'रीसेट',
    levelsLabel: 'लेवल',
    hintBtn: '🎬 संकेत',
    adUnavailable: 'अभी विज्ञापन उपलब्ध नहीं है।',
    audioMutedByYt: 'YouTube सेटिंग में ऑडियो म्यूट है।',
    sfxOn: 'ध्वनि ON',
    sfxOff: 'ध्वनि OFF',
    audioYtOff: 'YT म्यूट',
    replayBtn: 'फिर खेलें',
    nextLevelBtn: 'अगला',
    overtimeRewardBtn: '🎬 +30 सेकंड',
    extraMovesRewardBtn: '🎬 +3 चालें',
    overtimeGranted: '⏱ +30 सेकंड मिले!',
    extraMovesGranted: '+3 अतिरिक्त चालें मिलीं!',
    hintMovePrefix: 'संकेत:',
    dirRight: 'दाएं →',
    dirLeft: 'बाएं ←',
    dirDown: 'नीचे ↓',
    dirUp: 'ऊपर ↑',
    vehicleHero: 'लाल कार',
    vehicleCar: 'कार',
    vehicleTruck: 'ट्रक',
  },
};

let currentLangTag = 'en';
let currentStrings: LocalizedStrings = { ...EN };

export function normalizeLangCode(tag: string): string {
  const clean = (tag || 'en').trim().toLowerCase();
  if (!clean) return 'en';
  const base = clean.split(/[-_]/)[0];
  return LOCALE_TABLE[base] ? base : 'en';
}

export function setActiveLanguage(bcp47Tag: string): LocalizedStrings {
  currentLangTag = (bcp47Tag || 'en').trim() || 'en';
  const base = normalizeLangCode(currentLangTag);
  currentStrings = { ...EN, ...(LOCALE_TABLE[base] ?? {}) };
  return currentStrings;
}

export function getActiveLanguageTag(): string {
  return currentLangTag;
}

export function getStrings(): LocalizedStrings {
  return currentStrings;
}
