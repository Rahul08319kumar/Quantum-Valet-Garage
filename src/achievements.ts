import {
  AchievementBadgeDef,
  AchievementCategory,
  AchievementProgress,
  AchievementTier,
  SaveData,
} from './types';

export const TIER_META: Record<
  AchievementTier,
  { label: string; color: string; shortIcon: string; order: number }
> = {
  bronze: { label: 'BRONZE', color: '#e09155', shortIcon: '🥉', order: 0 },
  silver: { label: 'SILVER', color: '#cbd5e1', shortIcon: '🥈', order: 1 },
  gold: { label: 'GOLD', color: '#fbbf24', shortIcon: '🥇', order: 2 },
  platinum: { label: 'PLATINUM', color: '#38bdf8', shortIcon: '💎', order: 3 },
};

export const CATEGORY_LABELS: Record<'all' | AchievementCategory, string> = {
  all: 'ALL TROPHIES',
  mastery: 'MASTERY',
  campaign: 'CAMPAIGN',
  modes: 'MODES',
  community: 'COMMUNITY & STYLE',
};

export const ACHIEVEMENT_BADGES: AchievementBadgeDef[] = [
  // --- FEATURED CREATOR-REQUESTED MILESTONE TROPHIES ---
  {
    id: 'portal_master',
    title: 'Portal Master',
    description: 'Master spatial folding by warping vehicles through portals 25 times.',
    icon: '🌀',
    accent: 'cyan',
    tier: 'gold',
    category: 'mastery',
    target: 25,
  },
  {
    id: 'speed_parker',
    title: 'Speed Parker',
    description: 'Clear any garage deck in under 15 seconds.',
    icon: '⏱️',
    accent: 'amber',
    tier: 'silver',
    category: 'mastery',
    target: 1,
  },
  {
    id: 'scratch_free',
    title: 'Scratch-Free Perfectionist',
    description: 'Clear 5 decks at or under par with zero rewinds and zero bumps.',
    icon: '✨',
    accent: 'green',
    tier: 'platinum',
    category: 'mastery',
    target: 5,
  },

  // --- CAMPAIGN & PROGRESSION TROPHIES ---
  {
    id: 'first_valet',
    title: 'First Valet',
    description: 'Clear your first campaign garage deck.',
    icon: '🚗',
    accent: 'red',
    tier: 'bronze',
    category: 'campaign',
    target: 1,
  },
  {
    id: 'under_par',
    title: 'Par Crusher',
    description: 'Beat any level at or under par moves for a 3-star run.',
    icon: '⚡',
    accent: 'cyan',
    tier: 'bronze',
    category: 'mastery',
    target: 1,
  },
  {
    id: 'par_master',
    title: 'Three-Star Ace',
    description: 'Earn 3 stars on 5 different levels.',
    icon: '★',
    accent: 'amber',
    tier: 'silver',
    category: 'campaign',
    target: 5,
  },
  {
    id: 'star_collector',
    title: 'Star Collector',
    description: 'Collect 30 total stars across campaign decks.',
    icon: '✦',
    accent: 'amber',
    tier: 'gold',
    category: 'campaign',
    target: 30,
  },
  {
    id: 'campaign_veteran',
    title: 'Master Valet',
    description: 'Clear 15 campaign garage decks.',
    icon: '🏆',
    accent: 'green',
    tier: 'gold',
    category: 'campaign',
    target: 15,
  },
  {
    id: 'grand_valet',
    title: 'Grand Garage Legend',
    description: 'Clear 32 campaign garage decks across the full tower.',
    icon: '👑',
    accent: 'amber',
    tier: 'platinum',
    category: 'campaign',
    target: 32,
  },

  // --- PORTAL & TIME MASTERY TROPHIES ---
  {
    id: 'quantum_jumper',
    title: 'Gravity Shifter',
    description: 'Warp a vehicle through a portal to trigger a 90° Gravity Shift.',
    icon: '🔄',
    accent: 'cyan',
    tier: 'bronze',
    category: 'mastery',
    target: 1,
  },
  {
    id: 'gravity_bender',
    title: 'Quantum Drift',
    description: 'Trigger 10 total Portal Gravity Shifts.',
    icon: '🧭',
    accent: 'violet',
    tier: 'silver',
    category: 'mastery',
    target: 10,
  },
  {
    id: 'time_bender',
    title: 'Chrono Valet',
    description: 'Use Step-by-Step Time Rewind to undo a move.',
    icon: '↺',
    accent: 'violet',
    tier: 'bronze',
    category: 'mastery',
    target: 1,
  },

  // --- GAME MODES TROPHIES ---
  {
    id: 'daily_solver',
    title: 'Daily Driver',
    description: 'Complete a full 3-stage Daily Puzzle set.',
    icon: '📅',
    accent: 'green',
    tier: 'silver',
    category: 'modes',
    target: 1,
  },
  {
    id: 'coop_partners',
    title: 'Tag-Team Valets',
    description: 'Complete a garage deck together in Co-op 2P Mode.',
    icon: '🤝',
    accent: 'cyan',
    tier: 'silver',
    category: 'modes',
    target: 1,
  },
  {
    id: 'photo_pro',
    title: 'Studio Photographer',
    description: 'Capture a garage snapshot in Photo Mode.',
    icon: '📷',
    accent: 'amber',
    tier: 'bronze',
    category: 'modes',
    target: 1,
  },

  // --- COMMUNITY, EDITOR & PAINT SHOP TROPHIES ---
  {
    id: 'level_architect',
    title: 'Deck Architect',
    description: 'Test or save a custom puzzle in the 3D Level Editor.',
    icon: '🛠',
    accent: 'violet',
    tier: 'bronze',
    category: 'community',
    target: 1,
  },
  {
    id: 'community_critic',
    title: 'Community Valet',
    description: 'Play or rate 3 puzzles in the Community Level Sharing Hub.',
    icon: '🌐',
    accent: 'cyan',
    tier: 'silver',
    category: 'community',
    target: 3,
  },
  {
    id: 'community_publisher',
    title: 'Hub Creator',
    description: 'Publish a custom parking garage puzzle to the Community Hub.',
    icon: '🚀',
    accent: 'violet',
    tier: 'gold',
    category: 'community',
    target: 1,
  },
  {
    id: 'custom_stylist',
    title: 'Showroom Stylist',
    description: 'Unlock 2 custom paints, rims, or decals in the Paint Shop.',
    icon: '🎨',
    accent: 'red',
    tier: 'silver',
    category: 'community',
    target: 2,
  },
];

export interface BadgeEvalContext {
  save: SaveData;
  campaignLevelIds: Set<string>;
  justWonUnderOrAtPar?: boolean;
  justWonFast?: boolean;
  justWonScratchFree?: boolean;
  justCompletedDaily?: boolean;
  justCompletedCoop?: boolean;
  justTookPhoto?: boolean;
  justUsedEditor?: boolean;
  justPublishedCommunity?: boolean;
  justWarped?: boolean;
  justRewound?: boolean;
}

function computeCampaignMetrics(save: SaveData, campaignLevelIds: Set<string>) {
  let campaignClearedCount = 0;
  let totalCampaignStars = 0;
  let threeStarLevelCount = 0;

  for (const [lvlId, stars] of Object.entries(save.starsByLevel)) {
    if (stars >= 3) {
      threeStarLevelCount++;
    }
    if (campaignLevelIds.has(lvlId) && stars > 0) {
      campaignClearedCount++;
      totalCampaignStars += stars;
    }
  }
  return { campaignClearedCount, totalCampaignStars, threeStarLevelCount };
}

function getPaintShopUnlockCount(save: SaveData): number {
  const ps = save.paintShop;
  // Default save starts with 1 paint, 1 rim, 1 decal unlocked
  return (
    Math.max(0, ps.unlockedPaints.length - 1) +
    Math.max(0, ps.unlockedRims.length - 1) +
    Math.max(0, ps.unlockedDecals.length - 1)
  );
}

function getCommunityEngagementCount(save: SaveData): number {
  const plays = Object.values(save.communityPlaysById).reduce((a, b) => a + b, 0);
  const ratings = Object.keys(save.communityRatings).length;
  return plays + ratings;
}

/**
 * Computes live progress (current / target / percent) for any trophy badge.
 */
export function getBadgeProgress(
  badge: AchievementBadgeDef,
  save: SaveData,
  campaignLevelIds: Set<string>
): AchievementProgress {
  const unlockedAt = save.unlockedBadges[badge.id];
  const unlocked = Boolean(unlockedAt);
  const { campaignClearedCount, totalCampaignStars, threeStarLevelCount } = computeCampaignMetrics(
    save,
    campaignLevelIds
  );

  let current = 0;
  switch (badge.id) {
    case 'first_valet':
    case 'campaign_veteran':
    case 'grand_valet':
      current = campaignClearedCount;
      break;
    case 'under_par':
      current = Math.max(save.stats.parClears, threeStarLevelCount);
      break;
    case 'par_master':
      current = threeStarLevelCount;
      break;
    case 'star_collector':
      current = totalCampaignStars;
      break;
    case 'quantum_jumper':
    case 'gravity_bender':
    case 'portal_master':
      current = save.stats.totalWarps;
      break;
    case 'speed_parker':
      current = save.stats.fastClears;
      break;
    case 'scratch_free':
      current = save.stats.scratchFreeClears;
      break;
    case 'time_bender':
      current = save.stats.totalRewinds;
      break;
    case 'daily_solver':
      current = Math.max(save.stats.dailyCompleted, Object.keys(save.dailyBestByDate).length);
      break;
    case 'coop_partners':
      current = Math.max(save.stats.coopClears, Object.keys(save.coopBestScoreByLevel).length);
      break;
    case 'photo_pro':
      current = save.stats.photosTaken;
      break;
    case 'level_architect':
      current = Math.max(save.stats.editorUsed, save.customLevels.length);
      break;
    case 'community_critic':
      current = getCommunityEngagementCount(save);
      break;
    case 'community_publisher':
      current = Math.max(save.stats.communityPublished, save.communityLevels.length);
      break;
    case 'custom_stylist':
      current = getPaintShopUnlockCount(save);
      break;
    default:
      current = unlocked ? badge.target : 0;
  }

  const clamped = unlocked ? badge.target : Math.min(badge.target, Math.max(0, current));
  const percent = badge.target > 0 ? Math.min(100, Math.round((clamped / badge.target) * 100)) : 100;
  return {
    current: clamped,
    target: badge.target,
    unlocked,
    unlockedAt,
    percent,
  };
}

export function getTrophySummary(save: SaveData): {
  unlocked: number;
  total: number;
  tiers: Record<AchievementTier, { unlocked: number; total: number }>;
} {
  const tiers: Record<AchievementTier, { unlocked: number; total: number }> = {
    bronze: { unlocked: 0, total: 0 },
    silver: { unlocked: 0, total: 0 },
    gold: { unlocked: 0, total: 0 },
    platinum: { unlocked: 0, total: 0 },
  };
  let unlocked = 0;
  for (const badge of ACHIEVEMENT_BADGES) {
    tiers[badge.tier].total++;
    if (save.unlockedBadges[badge.id]) {
      tiers[badge.tier].unlocked++;
      unlocked++;
    }
  }
  return { unlocked, total: ACHIEVEMENT_BADGES.length, tiers };
}

/**
 * Evaluates all badge conditions and returns definitions of any newly unlocked trophies.
 */
export function evaluateNewBadges(ctx: BadgeEvalContext): AchievementBadgeDef[] {
  const { save, campaignLevelIds } = ctx;
  const newlyUnlocked: AchievementBadgeDef[] = [];

  const check = (id: string, condition: boolean) => {
    if (condition && !save.unlockedBadges[id]) {
      const def = ACHIEVEMENT_BADGES.find((b) => b.id === id);
      if (def) newlyUnlocked.push(def);
    }
  };

  for (const badge of ACHIEVEMENT_BADGES) {
    if (save.unlockedBadges[badge.id]) continue;
    const prog = getBadgeProgress(badge, save, campaignLevelIds);
    let met = prog.current >= badge.target;

    // Also allow instant flag triggers on the exact frame an action occurs
    if (!met) {
      if (badge.id === 'under_par' && ctx.justWonUnderOrAtPar) met = true;
      if (badge.id === 'speed_parker' && ctx.justWonFast) met = true;
      if (badge.id === 'quantum_jumper' && ctx.justWarped) met = true;
      if (badge.id === 'daily_solver' && ctx.justCompletedDaily) met = true;
      if (badge.id === 'coop_partners' && ctx.justCompletedCoop) met = true;
      if (badge.id === 'photo_pro' && ctx.justTookPhoto) met = true;
      if (badge.id === 'level_architect' && ctx.justUsedEditor) met = true;
      if (badge.id === 'community_publisher' && ctx.justPublishedCommunity) met = true;
      if (badge.id === 'time_bender' && ctx.justRewound) met = true;
      if (badge.id === 'scratch_free' && ctx.justWonScratchFree && save.stats.scratchFreeClears >= badge.target) {
        met = true;
      }
    }

    check(badge.id, met);
  }

  return newlyUnlocked;
}
