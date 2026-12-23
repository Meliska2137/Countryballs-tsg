export type Faction = 'szturm' | 'obrona' | 'wsparcie' | 'dyplomacja';

export type Rarity = 'zwykla' | 'rzadka' | 'epicka' | 'legendarna';

export type Difficulty = 'latwy' | 'normalny' | 'trudny';

export type GameScreen = 'TITLE_MENU' | 'COLLECTION' | 'PLAYING' | 'GAME_OVER';

export type Owner = 'player' | 'enemy';

export type TargetingMode =
  | null
  | {
      kind: 'battlecry_enemy';
      handUid: string;
      cardName: string;
      prompt: string;
    }
  | {
      kind: 'battlecry_ally';
      handUid: string;
      cardName: string;
      prompt: string;
    };

export interface CardDefinition {
  id: string;
  name: string;
  title: string;
  faction: Faction;
  rarity: Rarity;
  cost: number;
  attack: number;
  health: number;
  armor?: number;
  taunt?: boolean;
  charge?: boolean;
  firstStrike?: boolean;
  damageReduction?: number;
  needsEnemyTarget?: boolean;
  needsAllyTarget?: boolean;
  abilityName: string;
  abilityText: string;
  flavor: string;
  accentHex: string;
  imageUrl?: string;
}

export interface HandCard {
  uid: string;
  defId: string;
}

export interface BoardUnit {
  uid: string;
  defId: string;
  owner: Owner;
  attack: number;
  health: number;
  maxHealth: number;
  armor: number;
  canAttack: boolean;
  hasAttackedThisTurn: boolean;
  taunt: boolean;
  charge: boolean;
  firstStrike: boolean;
  damageReduction: number;
  shieldActive: boolean; // Finlandia one-time combat immunity
  enrageTriggered: boolean; // Polska low-HP enrage
}

export interface FloatingText {
  id: string;
  targetId: string; // unit uid | 'player-hero' | 'enemy-hero'
  text: string;
  tone: 'damage' | 'heal' | 'armor' | 'buff' | 'info';
}

export interface LogEntry {
  id: string;
  turn: number;
  actor: Owner | 'system';
  text: string;
}

export interface SavedStats {
  wins: number;
  losses: number;
  streak: number;
  bestStreak: number;
  winsByDifficulty: Record<Difficulty, number>;
  cardsPlayedCount: Record<string, number>;
  muted: boolean;
  lastDifficulty: Difficulty;
}

export interface MatchSummary {
  winner: Owner;
  turns: number;
  cardsPlayed: number;
  unitsDefeated: number;
  damageToEnemy: number;
  polskaSurvived: boolean;
  difficulty: Difficulty;
}
