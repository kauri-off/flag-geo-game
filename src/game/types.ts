export interface RoundRecord {
  id: string;
  date: number;
  mode: string;
  kind?: 'practice' | 'challenge';
  timedOut?: boolean;
  flagAlpha2: string;
  targetId: string;
  targetName: string;
  guessId: string | null;
  guessName: string | null;
  correct: boolean;
  timeMs: number;
}

export interface Stats {
  rounds: number;
  correct: number;
  accuracy: number; // 0..1
  avgTimeMs: number | null;
  bestTimeMs: number | null;
}
