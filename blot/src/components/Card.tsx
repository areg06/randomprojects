import { useId } from 'react';
import type { CSSProperties } from 'react';
import type { Card } from '../game/types';
import { SUIT_NAMES, SUIT_SYMBOLS } from '../game/types';
import './cards.css';

export interface CardViewProps {
  card?: Card;
  faceDown?: boolean;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  selected?: boolean;
  disabled?: boolean;
  onClick?: () => void;
  style?: CSSProperties;
  className?: string;
  label?: string;
}

const rankNames: Record<string, string> = {
  A: 'Տուզ', K: 'Արքա', Q: 'Դամա', J: 'Վալետ', '10': 'Տաս',
  '9': 'Ինը', '8': 'Ութ', '7': 'Յոթ',
};
const pipPositions: Record<string, [number, number][]> = {
  '7': [[25, 13], [75, 13], [25, 38], [75, 38], [50, 56], [25, 87], [75, 87]],
  '8': [[25, 13], [75, 13], [25, 38], [75, 38], [25, 62], [75, 62], [25, 87], [75, 87]],
  '9': [[25, 13], [75, 13], [25, 38], [75, 38], [50, 50], [25, 62], [75, 62], [25, 87], [75, 87]],
  '10': [[25, 13], [75, 13], [50, 26], [25, 38], [75, 38], [25, 62], [75, 62], [50, 74], [25, 87], [75, 87]],
};

function Court({ rank, symbol }: { rank: string; symbol: string }) {
  const crown = rank !== 'J';
  const patternId = `court-${useId().replace(/:/g, '')}`;
  return <svg className="playing-card-court" viewBox="0 0 100 154" aria-hidden="true">
    <defs><pattern id={patternId} width="5" height="5" patternUnits="userSpaceOnUse"><path d="M0 5 5 0" stroke="currentColor" strokeWidth=".5" opacity=".25" /></pattern></defs>
    <rect x="8" y="5" width="84" height="144" rx="2" fill="#efe4c9" stroke="currentColor" strokeWidth="1.3" />
    <rect x="12" y="9" width="76" height="136" fill={`url(#${patternId})`} />
    {[false, true].map((flipped) => <g key={String(flipped)} transform={flipped ? 'rotate(180 50 77)' : undefined}>
      <path d="M17 76 23 51 38 42 48 47 58 42 77 54 83 78Z" fill="#b99a58" stroke="currentColor" strokeWidth="1.3" />
      <path d="M24 58 41 48 50 61 60 48 74 60 73 77H26Z" fill="#214b45" stroke="currentColor" strokeWidth="1" />
      <path d="m33 62 10 15M38 57l12 18M61 56l-11 21M68 61 57 77" fill="none" stroke="#d7bc78" strokeWidth="2" />
      <path d="M39 25c0-14 24-14 25 0l-2 16-9 8-11-8Z" fill="#faf3df" stroke="currentColor" strokeWidth="1.2" />
      <path d="m39 25 2-12 17 1 7 13-7-5-9 2-5-5Z" fill="currentColor" opacity=".95" />
      {crown ? <path d="m38 14-1-9 8 5 5-8 5 8 9-5-2 9Z" fill="#c6a252" stroke="currentColor" strokeWidth="1" /> : <path d="M37 16 32 8l19-4 13 12Z" fill="#bc794e" stroke="currentColor" strokeWidth="1" />}
      <path d="M47 29h3m7 0h3m-6 1-2 6 4 1m-9 5h10" stroke="currentColor" strokeWidth="1" fill="none" />
      <path d={rank === 'Q' ? 'M39 27q-8 5-2 18l7 3-3-18M64 27q8 5 3 18l-7 3' : 'M39 27q-4 5 1 13m21-13q5 5 0 12'} stroke="currentColor" fill="none" strokeWidth="2" />
      <path d="m20 31 3 41m-7-27 13-1m-9-15 5-1" stroke="#ac8748" strokeWidth="2" />
      <text x="78" y="32" fill="currentColor" fontSize="18" fontFamily="Georgia,serif" textAnchor="middle">{symbol}</text>
    </g>)}
    <path d="M13 77h74" stroke="#b99a58" strokeWidth="2" />
    <path d="m42 77 8-6 8 6-8 6Z" fill="#d5bb7c" stroke="currentColor" strokeWidth=".7" />
  </svg>;
}

export function CardView({ card, faceDown = false, size = 'md', selected = false, disabled = false, onClick, style, className = '', label }: CardViewProps) {
  const isBack = faceDown || !card;
  const red = card?.suit === 'hearts' || card?.suit === 'diamonds';
  const symbol = card ? SUIT_SYMBOLS[card.suit] : '♠';
  const accessibleName = label || (card && !isBack ? `${SUIT_NAMES[card.suit]}, ${rankNames[card.rank]}` : 'Փակ խաղաթուղթ');
  const classes = `playing-card playing-card-${size}${isBack ? ' playing-card-back' : ''}${red ? ' playing-card-red' : ''}${selected ? ' playing-card-selected' : ''}${disabled ? ' playing-card-disabled' : ''} ${className}`.trim();
  const content = isBack ? <span className="playing-card-back-inner"><span className="playing-card-back-diamond"><span>♠</span></span></span> : <>
    <span className="playing-card-corner playing-card-corner-top"><b>{card!.rank}</b><span>{symbol}</span></span>
    <span className="playing-card-center" aria-hidden="true">
      {card!.rank === 'A' ? <span className="playing-card-ace">{symbol}</span> : ['J', 'Q', 'K'].includes(card!.rank) ? <Court rank={card!.rank} symbol={symbol} /> : pipPositions[card!.rank]?.map(([x, y], i) => <span className={`playing-card-pip${y > 50 ? ' playing-card-pip-flip' : ''}`} style={{ left: `${x}%`, top: `${y}%` }} key={i}>{symbol}</span>)}
    </span>
    <span className="playing-card-corner playing-card-corner-bottom"><b>{card!.rank}</b><span>{symbol}</span></span>
  </>;
  return onClick ? <button type="button" className={classes} style={style} disabled={disabled} onClick={onClick} aria-label={accessibleName} aria-pressed={selected}>{content}</button> : <div className={classes} style={style} role="img" aria-label={accessibleName}>{content}</div>;
}
