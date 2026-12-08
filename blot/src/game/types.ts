export const SUITS = ['clubs', 'diamonds', 'hearts', 'spades'] as const;
export const RANKS = ['7', '8', '9', '10', 'J', 'Q', 'K', 'A'] as const;
export type Suit = typeof SUITS[number];
export type Rank = typeof RANKS[number];
export type Trump = Suit | 'nt';
export type Seat = 0 | 1 | 2 | 3;
export type Team = 0 | 1;
export type Difficulty = 'beginner' | 'intermediate' | 'advanced';
export interface Card { id: string; suit: Suit; rank: Rank }
export interface Play { seat: Seat; card: Card }
export interface Trick { plays: Play[]; winner: Seat; points: number }
export interface Contract { bid: number; trump: Trump; seat: Seat; doubling: 0 | 1 | 2; kaput: boolean }
export interface AuctionEntry { seat: Seat; kind: 'bid' | 'pass' | 'kontra' | 'rekontra' | 'accept'; bid?: number; trump?: Trump; kaput?: boolean }
export interface Declaration { id: string; name: string; cards: Card[]; points: number; kind: 'sequence' | 'four'; top: Rank; trump: boolean }
export interface RoundResult {
  made: boolean; rawPoints: [number, number]; tricks: [number, number]; bonuses: [number, number];
  capturedSai: [number, number]; awarded: [number, number]; multiplier: number; kaput: boolean; reverseKaput: boolean;
  declaringTeam: Team; explanations: string[];
}
export interface DecisionRecord { seat: Seat; card: Card; recommended: Card; reason: string; trickIndex: number }
export interface GameState {
  version: 1; matchId?: string; advancedOnly?: boolean; seed: number; dealer: Seat; turn: Seat;
  phase: 'auction' | 'doubleResponse' | 'play' | 'trickEnd' | 'handEnd' | 'matchEnd';
  hands: Card[][]; originalHands: Card[][]; trick: Play[]; completedTricks: Trick[];
  contract: Contract | null; passes: number; scores: [number, number]; handNo: number; target: 101 | 301;
  auction: AuctionEntry[]; announced: boolean[]; declarations: Declaration[][]; blotCalled: boolean[];
  roundResult: RoundResult | null; winner: Team | null; lastAction: string; decisions: DecisionRecord[];
}
export type GameAction =
  | { type: 'bid'; bid: number; trump: Trump; kaput?: boolean }
  | { type: 'pass' } | { type: 'kontra' } | { type: 'accept' } | { type: 'rekontra' }
  | { type: 'announce' } | { type: 'play'; cardId: string; blot?: boolean }
  | { type: 'collect' } | { type: 'nextHand' };
export interface Observation {
  seat: Seat; hand: Card[]; trick: Play[]; completedTricks: Trick[]; contract: Contract | null;
  turn: Seat; dealer: Seat; phase: GameState['phase']; auction: AuctionEntry[];
  handCounts: number[]; announced: boolean[]; publicDeclarations: Declaration[][]; scores: [number, number];
  blotCalled?: boolean[];
}
export interface Recommendation {
  card: Card; reason: string; confidence: 'forced' | 'suggested';
  alternatives?: { cardId: string; loss: number; standardError: number }[];
}
export const SUIT_SYMBOLS: Record<Trump, string> = { clubs: '♣', diamonds: '♦', hearts: '♥', spades: '♠', nt: 'Բ' };
export const SUIT_NAMES: Record<Trump, string> = { clubs: 'Խաչ', diamonds: 'Քյար', hearts: 'Սիրտ', spades: 'Ղառ', nt: 'Բոյ' };
export const SEAT_NAMES = ['Դու', 'Արամ', 'Անի', 'Դավիթ'];
export const teamOf = (seat: Seat): Team => (seat % 2) as Team;
export const nextSeat = (seat: Seat): Seat => ((seat + 1) % 4) as Seat;
