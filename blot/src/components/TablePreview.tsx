import { ArrowUpRight, Sparkles } from 'lucide-react';
import type { Card, Rank, Suit } from '../game/types';
import { CardView } from './Card';

const card = (rank: Rank, suit: Suit): Card => ({ id: `${suit}-${rank}`, rank, suit });
const hand = [card('A', 'spades'), card('K', 'hearts'), card('Q', 'hearts'), card('9', 'clubs'), card('J', 'clubs')];

export function TablePreview({ onPlay }: { onPlay: () => void }) {
  return <div className="hero-preview" aria-label="Բլոտի ուսումնական սեղան">
    <div className="hero-preview-aura" />
    <div className="hero-preview-table"><div className="hero-preview-table-ring" /><div className="hero-preview-watermark">♠</div><span className="hero-preview-table-mark">ԲԼՈՏԻ ԴՊՐՈՑ</span></div>
    <div className="hero-preview-seat hero-preview-seat-top"><span className="hero-preview-avatar">Ա</span><span>Անի <i>քո խաղընկերը</i></span></div>
    <div className="hero-preview-seat hero-preview-seat-left"><span className="hero-preview-avatar">Դ</span><span>Դավիթ</span></div>
    <div className="hero-preview-seat hero-preview-seat-right"><span className="hero-preview-avatar">Ա</span><span>Արամ</span></div>
    <div className="hero-preview-hidden hero-preview-hidden-left" aria-hidden="true">{[0, 1, 2].map(i => <CardView key={i} faceDown size="xs" style={{ transform: `rotate(${i * 7 - 7}deg)`, marginLeft: i ? -25 : 0 }} />)}</div>
    <div className="hero-preview-hidden hero-preview-hidden-right" aria-hidden="true">{[0, 1, 2].map(i => <CardView key={i} faceDown size="xs" style={{ transform: `rotate(${i * 7 - 7}deg)`, marginLeft: i ? -25 : 0 }} />)}</div>
    <div className="hero-preview-trump"><span>ԿՈԶԻՐ</span><b>♣</b></div>
    <div className="hero-preview-center-cards" aria-hidden="true"><CardView card={card('A', 'diamonds')} size="sm" className="hero-preview-played hero-preview-played-one" /><CardView card={card('7', 'diamonds')} size="sm" className="hero-preview-played hero-preview-played-two" /><CardView card={card('K', 'diamonds')} size="sm" className="hero-preview-played hero-preview-played-three" /></div>
    <button className="hero-preview-hint" type="button" onClick={onPlay}><span className="hero-preview-hint-icon"><Sparkles size={14} /></span><span>Քո հերթն է։ Սկսե՞նք։</span><ArrowUpRight size={14} /></button>
    <div className="hero-preview-hand" aria-hidden="true">{hand.map((c, i) => <CardView card={c} key={c.id} size="lg" className={`hero-preview-hand-card hero-preview-hand-card-${i}`} />)}</div>
    <span className="hero-preview-gold-token" aria-hidden="true">Բ</span>
    <span className="hero-preview-note"><span />Սովորելու լավագույն ձևը՝ խաղալն է</span>
  </div>;
}
export default TablePreview;
