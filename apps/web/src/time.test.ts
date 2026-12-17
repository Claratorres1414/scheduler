import { describe, expect, it } from 'vitest';
import { businessDateOf } from './time';

describe('businessDateOf', () => {
  it('devolve o dia de São Paulo mesmo quando em UTC já é o dia seguinte', () => {
    // 2027-01-05 22:00 em São Paulo (UTC-3) = 2027-01-06 01:00 em UTC.
    expect(businessDateOf(new Date('2027-01-06T01:00:00Z'))).toBe('2027-01-05');
  });

  it('devolve o dia de São Paulo quando em UTC ainda é o dia anterior', () => {
    // 2027-01-06 00:30 em São Paulo = 2027-01-06 03:30 em UTC.
    expect(businessDateOf(new Date('2027-01-06T03:30:00Z'))).toBe('2027-01-06');
  });
});
