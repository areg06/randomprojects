import { describe, expect, it } from 'vitest';
import { explainCardMove } from './explain';
import { legalCards, makeCard, trickWinner } from './engine';
import type { Card, Play, Rank, Seat, Suit, Trump } from './types';

const c = (rank: Rank, suit: Suit) => makeCard(rank, suit);
const p = (seat: Seat, rank: Rank, suit: Suit): Play => ({ seat, card: c(rank, suit) });
function explain(hand: Card[], trick: Play[], trump: Trump, rank: Rank, suit: Suit) {
  return explainCardMove(hand, trick, trump, 0, c(rank, suit));
}

describe('rule-specific explanations at the learning table', () => {
  it('lets the first player choose any card and explains what a lead establishes', () => {
    const hand = [c('7', 'hearts'), c('J', 'spades'), c('A', 'clubs')];
    for (const card of hand) {
      const result = explainCardMove(hand, [], 'spades', 0, card);
      expect(result.legal).toBe(true);
      expect(result.rule).toBe('lead');
      expect(result.reason).toContain('առաջին');
    }
  });

  it('requires the led suit before a powerful trump, without requiring an ordinary raise', () => {
    const hand = [c('7', 'hearts'), c('J', 'spades')];
    const trick = [p(3, 'A', 'hearts')];
    expect(legalCards(hand, trick, 'spades', 0).map(card => card.id)).toEqual(['hearts-7']);
    const refused = explain(hand, trick, 'spades', 'J', 'spades');
    expect(refused).toMatchObject({ legal: false, rule: 'follow' });
    expect(refused.reason).toContain('Սիրտ');
    expect(refused.reason).toContain('պետք է');
    const following = explain(hand, trick, 'spades', '7', 'hearts');
    expect(following).toMatchObject({ legal: true, rule: 'follow' });
    expect(following.reason).toContain('պարտադիր չէ բարձրացնել');
  });

  it('requires raising a trump lead even while the partner is winning', () => {
    const hand = [c('J', 'spades'), c('A', 'spades'), c('A', 'hearts')];
    const trick = [p(2, '9', 'spades'), p(3, '7', 'spades')];
    expect(trickWinner(trick, 'spades')).toBe(2);
    expect(legalCards(hand, trick, 'spades', 0).map(card => card.id)).toEqual(['spades-J']);
    const low = explain(hand, trick, 'spades', 'A', 'spades');
    expect(low).toMatchObject({ legal: false, rule: 'raise' });
    expect(low.reason).toContain('նույնիսկ եթե հիմա գործընկերդ');
    expect(explain(hand, trick, 'spades', 'J', 'spades')).toMatchObject({ legal: true, rule: 'follow' });
  });

  it('permits discarding for a winning partner only when void in the led suit', () => {
    const trick = [p(1, '10', 'clubs'), p(2, 'A', 'clubs'), p(3, '7', 'clubs')];
    const hand = [c('A', 'hearts'), c('7', 'spades')];
    expect(legalCards(hand, trick, 'spades', 0)).toHaveLength(2);
    const result = explain(hand, trick, 'spades', 'A', 'hearts');
    expect(result).toMatchObject({ legal: true, rule: 'partner' });
    expect(result.reason).toContain('Չախելը պարտադիր չէ');
    const withClub = [...hand, c('8', 'clubs')];
    expect(explain(withClub, trick, 'spades', 'A', 'hearts')).toMatchObject({ legal: false, rule: 'follow' });
  });

  it('requires overtrumping when a higher trump is available after being void', () => {
    const trick = [p(1, 'A', 'clubs'), p(2, '8', 'spades'), p(3, '9', 'spades')];
    const hand = [c('J', 'spades'), c('7', 'spades'), c('A', 'hearts')];
    expect(legalCards(hand, trick, 'spades', 0).map(card => card.id)).toEqual(['spades-J']);
    expect(explain(hand, trick, 'spades', '7', 'spades')).toMatchObject({ legal: false, rule: 'raise' });
    expect(explain(hand, trick, 'spades', 'A', 'hearts')).toMatchObject({ legal: false, rule: 'trump' });
    expect(explain(hand, trick, 'spades', 'J', 'spades')).toMatchObject({ legal: true, rule: 'trump' });
  });

  it('explains why a losing lower trump is still mandatory in this rules profile', () => {
    const trick = [p(1, '10', 'clubs'), p(2, '7', 'hearts'), p(3, 'J', 'spades')];
    const hand = [c('7', 'spades'), c('A', 'hearts')];
    expect(legalCards(hand, trick, 'spades', 0).map(card => card.id)).toEqual(['spades-7']);
    const undertrump = explain(hand, trick, 'spades', '7', 'spades');
    expect(undertrump).toMatchObject({ legal: true, rule: 'trump' });
    expect(undertrump.title).toContain('Ցածր կոզիրն էլ է պարտադիր');
    expect(trickWinner([...trick, p(0, '7', 'spades')], 'spades')).toBe(3);
    expect(explain(hand, trick, 'spades', 'A', 'hearts').legal).toBe(false);
  });

  it('keeps following suit in Boy but never invents a trump obligation', () => {
    const trick = [p(3, 'K', 'clubs')];
    const hand = [c('7', 'clubs'), c('A', 'hearts')];
    expect(explain(hand, trick, 'nt', 'A', 'hearts')).toMatchObject({ legal: false, rule: 'follow' });
    const voidHand = [c('A', 'hearts'), c('J', 'spades')];
    const result = explain(voidHand, trick, 'nt', 'A', 'hearts');
    expect(result).toMatchObject({ legal: true, rule: 'discard' });
    expect(result.title).toBe('Բոյում չախել չկա');
    expect(trickWinner([...trick, p(0, 'A', 'hearts')], 'nt')).toBe(3);
  });

  it('permits a discard when neither the led suit nor a trump is held', () => {
    const hand = [c('7', 'hearts'), c('A', 'diamonds')];
    const trick = [p(3, 'A', 'clubs')];
    for (const card of hand) {
      expect(explainCardMove(hand, trick, 'spades', 0, card)).toMatchObject({ legal: true, rule: 'discard' });
    }
  });

  it('never labels a card outside the hand as playable', () => {
    const hand = [c('7', 'hearts')];
    expect(explain(hand, [p(3, 'Q', 'hearts')], 'spades', 'A', 'hearts').legal).toBe(false);
  });
});
