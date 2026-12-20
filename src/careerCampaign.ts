import { CAMPAIGN_LEVELS } from './levels';
import { CareerSaveData, LevelDef } from './types';

export interface CareerRewardDef {
  category: 'paint' | 'rim' | 'decal';
  itemId: string;
  label: string;
}

export interface CareerMissionDef {
  id: string;
  tier: 1 | 2 | 3 | 4;
  orderInTier: 1 | 2 | 3;
  isBoss: boolean;
  title: string;
  vipName: string;
  vipTitle: string;
  vipPortraitIcon: string;
  vipAccent: string;
  vipBgGradient: string;
  briefingQuote: string;
  victoryQuote: string;
  /** Optional strict move cap (null = unlimited) */
  moveLimit: number | null;
  /** Optional countdown timer in seconds (null = unlimited) */
  timeLimitSec: number | null;
  /** Exclusive Paint Shop reward unlocked upon first clear */
  reward: CareerRewardDef;
  /** Visual lighting mood recommendation for dramatic boss/VIP staging */
  preferredLighting?: 'day' | 'evening';
  /** Underlying playable 6x6 LevelDef */
  level: LevelDef;
}

export interface CareerTierDef {
  tier: 1 | 2 | 3 | 4;
  name: string;
  rankBadge: string;
  subtitle: string;
  accent: string;
  unlockHint: string;
}

export const CAREER_TIERS: CareerTierDef[] = [
  {
    tier: 1,
    name: 'Rookie Valet',
    rankBadge: 'TIER I',
    subtitle: 'Ground-floor VIP pickups and your first executive motorcade.',
    accent: '#00e8ff',
    unlockHint: 'Available from day one',
  },
  {
    tier: 2,
    name: 'Penthouse Specialist',
    rankBadge: 'TIER II',
    subtitle: 'High-stakes rooftop deliveries with oil slicks and security gates.',
    accent: '#fbbf24',
    unlockHint: 'Clear Tier I Boss Garage to unlock',
  },
  {
    tier: 3,
    name: 'Quantum Concierge',
    rankBadge: 'TIER III',
    subtitle: 'Shifting twin portals and eccentric interdimensional clientele.',
    accent: '#a855f7',
    unlockHint: 'Clear Tier II Boss Garage to unlock',
  },
  {
    tier: 4,
    name: 'Master Boss Garages',
    rankBadge: 'TIER IV',
    subtitle: 'The ultimate subterranean vaults reserved for legendary valets.',
    accent: '#ff3b4e',
    unlockHint: 'Clear Tier III Boss Garage to unlock',
  },
];

export const DEFAULT_CAREER_SAVE: CareerSaveData = {
  completedMissions: {},
  unlockedRewards: [],
  highestTierUnlocked: 1,
};

function buildCareerLevel(
  baseIndex: number,
  overrides: {
    id: string;
    number: number;
    name: string;
    subtitle: string;
    heroColor?: string;
    extraSwapInterval?: number;
  }
): LevelDef {
  const src = CAMPAIGN_LEVELS[Math.max(0, Math.min(CAMPAIGN_LEVELS.length - 1, baseIndex))];
  const cloned = structuredClone(src);
  cloned.id = overrides.id;
  cloned.number = overrides.number;
  cloned.name = overrides.name;
  cloned.subtitle = overrides.subtitle;
  if (overrides.heroColor) {
    const hero = cloned.vehicles.find((v) => v.isHero);
    if (hero) hero.color = overrides.heroColor;
  }
  if (overrides.extraSwapInterval !== undefined && cloned.portals.length >= 4) {
    cloned.portalSwapInterval = overrides.extraSwapInterval;
  }
  return cloned;
}

export const CAREER_MISSIONS: CareerMissionDef[] = [
  // ==================== TIER 1: ROOKIE VALET ====================
  {
    id: 'career_t1_m1',
    tier: 1,
    orderInTier: 1,
    isBoss: false,
    title: 'Espresso Express',
    vipName: 'Countess Evelyn',
    vipTitle: 'Society Heiress',
    vipPortraitIcon: '👑',
    vipAccent: '#f472b6',
    vipBgGradient: 'linear-gradient(135deg, #9d174d 0%, #db2777 100%)',
    briefingQuote: '"My oat-milk macchiato is cooling by the second! Fetch my coupe in 8 moves or fewer, darling."',
    victoryQuote: '"Still piping hot! You have velvet hands, rookie. Keep this custom pearl formula."',
    moveLimit: 8,
    timeLimitSec: null,
    reward: {
      category: 'paint',
      itemId: 'rose_velvet',
      label: 'Velvet Rose Pearl Paint',
    },
    preferredLighting: 'day',
    level: buildCareerLevel(0, {
      id: 'career_t1_m1',
      number: 1,
      name: 'Espresso Express',
      subtitle: 'VIP Request: Countess Evelyn • Move Limit: 8',
    }),
  },
  {
    id: 'career_t1_m2',
    tier: 1,
    orderInTier: 2,
    isBoss: false,
    title: 'Bassline Soundcheck',
    vipName: 'DJ Flux',
    vipTitle: 'Neon Turntablist',
    vipPortraitIcon: '🎧',
    vipAccent: '#38bdf8',
    vipBgGradient: 'linear-gradient(135deg, #0369a1 0%, #06b6d4 100%)',
    briefingQuote: '"Set starts in 60 seconds! Slide my ride past these vans before the club crowd riots!"',
    victoryQuote: '"Right on the drop! Slap this VIP Crown Stripe on your fleet—you earned it."',
    moveLimit: null,
    timeLimitSec: 60,
    reward: {
      category: 'decal',
      itemId: 'vip_crest',
      label: 'VIP Crown Stripe Decal',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(3, {
      id: 'career_t1_m2',
      number: 2,
      name: 'Bassline Soundcheck',
      subtitle: 'VIP Request: DJ Flux • 60s Delivery',
    }),
  },
  {
    id: 'career_t1_boss',
    tier: 1,
    orderInTier: 3,
    isBoss: true,
    title: 'BOSS: Motorcade Lockdown',
    vipName: 'Mayor Sterling',
    vipTitle: 'City Hall VIP Boss',
    vipPortraitIcon: '🎩',
    vipAccent: '#fbbf24',
    vipBgGradient: 'linear-gradient(135deg, #92400e 0%, #f59e0b 100%)',
    briefingQuote: '"Press conference is live! Navigate the portal bay and clear my motorcade within 12 moves and 75 seconds!"',
    victoryQuote: '"Splendid composure under pressure! I am promoting you to Penthouse Specialist—take these Platinum Turbines."',
    moveLimit: 12,
    timeLimitSec: 75,
    reward: {
      category: 'rim',
      itemId: 'platinum_turbine',
      label: 'Platinum Turbine Rims',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(9, {
      id: 'career_t1_boss',
      number: 3,
      name: 'BOSS: Motorcade Lockdown',
      subtitle: 'TIER I BOSS • Mayor Sterling • 12 Moves / 75s',
    }),
  },

  // ==================== TIER 2: PENTHOUSE SPECIALIST ====================
  {
    id: 'career_t2_m1',
    tier: 2,
    orderInTier: 1,
    isBoss: false,
    title: 'Truffle Soufflé Rush',
    vipName: 'Chef Bellini',
    vipTitle: 'Five-Star Culinary Maestro',
    vipPortraitIcon: '👨‍🍳',
    vipAccent: '#f59e0b',
    vipBgGradient: 'linear-gradient(135deg, #b45309 0%, #fbbf24 100%)',
    briefingQuote: '"If this soufflé deflates in traffic, I will weep! Dodge the oil slick and deliver my coupe in 65 seconds!"',
    victoryQuote: '"Magnifico! Not a single tremor in the crust! Enjoy this Champagne Silk clearcoat."',
    moveLimit: null,
    timeLimitSec: 65,
    reward: {
      category: 'paint',
      itemId: 'champagne_silk',
      label: 'Champagne Silk Paint',
    },
    preferredLighting: 'day',
    level: buildCareerLevel(11, {
      id: 'career_t2_m1',
      number: 4,
      name: 'Truffle Soufflé Rush',
      subtitle: 'VIP Request: Chef Bellini • 65s Delivery',
    }),
  },
  {
    id: 'career_t2_m2',
    tier: 2,
    orderInTier: 2,
    isBoss: false,
    title: 'Temporal Calibration',
    vipName: 'Prof. Paradox',
    vipTitle: 'Quantum Horologist',
    vipPortraitIcon: '🔬',
    vipAccent: '#22d3ee',
    vipBgGradient: 'linear-gradient(135deg, #0e7490 0%, #00e8ff 100%)',
    briefingQuote: '"Fascinating! My flux-capacitor coupe only tolerates 13 slides before desynchronizing. Proceed precisely."',
    victoryQuote: '"Impeccable causality! Please accept my Chrono Circuit vinyl schematics."',
    moveLimit: 13,
    timeLimitSec: null,
    reward: {
      category: 'decal',
      itemId: 'chrono_grid',
      label: 'Chrono Circuit Decal',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(14, {
      id: 'career_t2_m2',
      number: 5,
      name: 'Temporal Calibration',
      subtitle: 'VIP Request: Prof. Paradox • Move Limit: 13',
    }),
  },
  {
    id: 'career_t2_boss',
    tier: 2,
    orderInTier: 3,
    isBoss: true,
    title: 'BOSS: Sky-Deck Lockout',
    vipName: 'Lady Aurelia',
    vipTitle: 'Penthouse Gala Boss',
    vipPortraitIcon: '💎',
    vipAccent: '#f59e0b',
    vipBgGradient: 'linear-gradient(135deg, #78350f 0%, #eab308 100%)',
    briefingQuote: '"The twin portals are live and my gala limousine is boxed in! Free it in 16 moves before the red carpet closes!"',
    victoryQuote: '"Breathtaking! Welcome to the Quantum Concierge wing—Obsidian Gold suits your talent."',
    moveLimit: 16,
    timeLimitSec: 85,
    reward: {
      category: 'paint',
      itemId: 'obsidian_gold',
      label: 'Obsidian Gold Paint',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(19, {
      id: 'career_t2_boss',
      number: 6,
      name: 'BOSS: Sky-Deck Lockout',
      subtitle: 'TIER II BOSS • Lady Aurelia • Twin Portals',
    }),
  },

  // ==================== TIER 3: QUANTUM CONCIERGE ====================
  {
    id: 'career_t3_m1',
    tier: 3,
    orderInTier: 1,
    isBoss: false,
    title: 'Orbital Launch Window',
    vipName: 'Captain Nova',
    vipTitle: 'Stratosphere Pilot',
    vipPortraitIcon: '🚀',
    vipAccent: '#38bdf8',
    vipBgGradient: 'linear-gradient(135deg, #1d4ed8 0%, #38bdf8 100%)',
    briefingQuote: '"Launch window closes in 75 seconds! Respect the one-way thruster lanes and get me to the tarmac!"',
    victoryQuote: '"Cleared for takeoff! Equip these Quantum Halo rims for your next shift."',
    moveLimit: null,
    timeLimitSec: 75,
    reward: {
      category: 'rim',
      itemId: 'quantum_halo',
      label: 'Quantum Halo Rims',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(28, {
      id: 'career_t3_m1',
      number: 7,
      name: 'Orbital Launch Window',
      subtitle: 'VIP Request: Captain Nova • 75s One-Way Deck',
    }),
  },
  {
    id: 'career_t3_m2',
    tier: 3,
    orderInTier: 2,
    isBoss: false,
    title: 'Encore at Midnight',
    vipName: 'Maestro Vivaldi',
    vipTitle: 'Symphony Conductor',
    vipPortraitIcon: '🎻',
    vipAccent: '#c084fc',
    vipBgGradient: 'linear-gradient(135deg, #581c87 0%, #a855f7 100%)',
    briefingQuote: '"Every slide must be a crescendo! Bring my coupe out of the shifting deck in 16 moves—not one note more!"',
    victoryQuote: '"Bravo! Encore! Let this Stardust Wave vinyl adorn your finest vehicle."',
    moveLimit: 16,
    timeLimitSec: null,
    reward: {
      category: 'decal',
      itemId: 'stardust_wave',
      label: 'Stardust Wave Decal',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(36, {
      id: 'career_t3_m2',
      number: 8,
      name: 'Encore at Midnight',
      subtitle: 'VIP Request: Maestro Vivaldi • Shifting Portals',
    }),
  },
  {
    id: 'career_t3_boss',
    tier: 3,
    orderInTier: 3,
    isBoss: true,
    title: 'BOSS: Singularity Vault',
    vipName: 'Director Zero',
    vipTitle: 'Sub-Basement Syndicate Boss',
    vipPortraitIcon: '🕶️',
    vipAccent: '#a855f7',
    vipBgGradient: 'linear-gradient(135deg, #3b0764 0%, #9333ea 100%)',
    briefingQuote: '"Portals swap every 3 moves down here. Security gates, oil slicks, zero mercy. Show me why they call you Concierge."',
    victoryQuote: '"Impressive. You bent the vault to your will. Prismatic Opal is yours—and Master Boss Garages are now open."',
    moveLimit: 18,
    timeLimitSec: 95,
    reward: {
      category: 'paint',
      itemId: 'prismatic_opal',
      label: 'Prismatic Opal Paint',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(38, {
      id: 'career_t3_boss',
      number: 9,
      name: 'BOSS: Singularity Vault',
      subtitle: 'TIER III BOSS • Director Zero • Shifting Vault',
    }),
  },

  // ==================== TIER 4: MASTER BOSS GARAGES ====================
  {
    id: 'career_t4_m1',
    tier: 4,
    orderInTier: 1,
    isBoss: false,
    title: 'Prototype Midnight Run',
    vipName: 'Grandmaster Kai',
    vipTitle: 'Underground Drift Legend',
    vipPortraitIcon: '🏁',
    vipAccent: '#fb7185',
    vipBgGradient: 'linear-gradient(135deg, #881337 0%, #f43f5e 100%)',
    briefingQuote: '"My one-of-one prototype is trapped behind phase-locked portals. 85 seconds on the clock—no hesitation!"',
    victoryQuote: '"Cleanest line I have ever seen in a garage. Take my Solar Prism rims!"',
    moveLimit: null,
    timeLimitSec: 85,
    reward: {
      category: 'rim',
      itemId: 'solar_prism',
      label: 'Solar Prism Rims',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(45, {
      id: 'career_t4_m1',
      number: 10,
      name: 'Prototype Midnight Run',
      subtitle: 'VIP Request: Grandmaster Kai • 85s Master Deck',
    }),
  },
  {
    id: 'career_t4_m2',
    tier: 4,
    orderInTier: 2,
    isBoss: false,
    title: 'Royal Convoy Extraction',
    vipName: 'Empress Solara',
    vipTitle: 'Sovereign Collector',
    vipPortraitIcon: '☀️',
    vipAccent: '#fbbf24',
    vipBgGradient: 'linear-gradient(135deg, #9a3412 0%, #f59e0b 100%)',
    briefingQuote: '"The royal flagship must exit before the solar eclipse! 18 moves maximum across the shifting vault."',
    victoryQuote: '"Majestic precision! Wear the Imperial Wings decal with pride, Master Valet."',
    moveLimit: 18,
    timeLimitSec: null,
    reward: {
      category: 'decal',
      itemId: 'imperial_wings',
      label: 'Imperial Wings Decal',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(47, {
      id: 'career_t4_m2',
      number: 11,
      name: 'Royal Convoy Extraction',
      subtitle: 'VIP Request: Empress Solara • Move Limit: 18',
    }),
  },
  {
    id: 'career_t4_boss',
    tier: 4,
    orderInTier: 3,
    isBoss: true,
    title: 'FINAL BOSS: Quantum Apex',
    vipName: 'The Grand Concierge',
    vipTitle: 'Apex Garage Overlord',
    vipPortraitIcon: '🏆',
    vipAccent: '#ff3b4e',
    vipBgGradient: 'linear-gradient(135deg, #7f1d1d 0%, #ef4444 50%, #f59e0b 100%)',
    briefingQuote: '"Welcome to the Apex Vault. Shifting portals, locked gates, slick decks—deliver the flagship in 20 moves & 110 seconds to claim the crown!"',
    victoryQuote: '"Unbelievable! You are officially the Supreme Quantum Valet! The legendary Apex Nebula finish belongs to you."',
    moveLimit: 20,
    timeLimitSec: 110,
    reward: {
      category: 'paint',
      itemId: 'apex_nebula',
      label: 'Apex Nebula Paint',
    },
    preferredLighting: 'evening',
    level: buildCareerLevel(50, {
      id: 'career_t4_boss',
      number: 12,
      name: 'FINAL BOSS: Quantum Apex',
      subtitle: 'FINAL BOSS • The Grand Concierge • Ultimate Vault',
    }),
  },
];

export function getCareerMissionById(id: string): CareerMissionDef | undefined {
  return CAREER_MISSIONS.find((m) => m.id === id);
}

export function getCareerTierMissions(tier: 1 | 2 | 3 | 4): CareerMissionDef[] {
  return CAREER_MISSIONS.filter((m) => m.tier === tier);
}

export function getNextCareerMission(currentId: string): CareerMissionDef | null {
  const idx = CAREER_MISSIONS.findIndex((m) => m.id === currentId);
  if (idx < 0 || idx >= CAREER_MISSIONS.length - 1) return null;
  return CAREER_MISSIONS[idx + 1];
}

export function isCareerTierUnlocked(tier: 1 | 2 | 3 | 4, save: CareerSaveData): boolean {
  if (tier === 1) return true;
  if (save.highestTierUnlocked >= tier) return true;
  // Also unlock if previous tier's boss is completed
  const prevBoss = CAREER_MISSIONS.find((m) => m.tier === tier - 1 && m.isBoss);
  return Boolean(prevBoss && save.completedMissions[prevBoss.id]);
}

export function getCareerSummary(save: CareerSaveData): {
  completedCount: number;
  totalCount: number;
  totalStars: number;
  maxStars: number;
  rankTitle: string;
} {
  let completedCount = 0;
  let totalStars = 0;
  for (const m of CAREER_MISSIONS) {
    const rec = save.completedMissions[m.id];
    if (rec) {
      completedCount += 1;
      totalStars += rec.stars;
    }
  }
  const finalBossCleared = Boolean(save.completedMissions['career_t4_boss']);
  const rankTitle = finalBossCleared
    ? 'Supreme Quantum Valet'
    : save.highestTierUnlocked >= 4
      ? 'Master Boss Valet'
      : save.highestTierUnlocked >= 3
        ? 'Quantum Concierge'
        : save.highestTierUnlocked >= 2
          ? 'Penthouse Specialist'
          : 'Rookie Valet';
  return {
    completedCount,
    totalCount: CAREER_MISSIONS.length,
    totalStars,
    maxStars: CAREER_MISSIONS.length * 3,
    rankTitle,
  };
}
