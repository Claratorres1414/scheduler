import { describe, expect, it } from 'vitest';
import { addDaysToDate, businessDateOf, businessDayOfWeek } from './time';

describe('businessDayOfWeek', () => {
  it('dá o dia da semana em São Paulo ao meio-dia', () => {
    // 2027-01-05 é terça-feira.
    expect(businessDayOfWeek(new Date('2027-01-05T15:00:00Z'))).toBe('TUE');
  });

  it('usa o dia de São Paulo quando em UTC já é o dia seguinte', () => {
    // 2027-01-06 02:30 UTC é 2027-01-05 23:30 em São Paulo (terça), não quarta.
    expect(businessDayOfWeek(new Date('2027-01-06T02:30:00Z'))).toBe('TUE');
  });

  it('vira o dia exatamente à meia-noite de São Paulo', () => {
    // 2027-01-06 03:00 UTC é 2027-01-06 00:00 em São Paulo (quarta).
    expect(businessDayOfWeek(new Date('2027-01-06T03:00:00Z'))).toBe('WED');
    expect(businessDayOfWeek(new Date('2027-01-06T02:59:59Z'))).toBe('TUE');
  });

  it('segunda e domingo saem como MON e SUN', () => {
    // 2027-01-04 é segunda-feira; 2027-01-10 é domingo.
    expect(businessDayOfWeek(new Date('2027-01-04T12:00:00Z'))).toBe('MON');
    expect(businessDayOfWeek(new Date('2027-01-10T12:00:00Z'))).toBe('SUN');
  });
});

describe('addDaysToDate', () => {
  it('soma 84 dias (limite de 12 semanas) a uma data YYYY-MM-DD', () => {
    expect(addDaysToDate('2027-01-05', 84)).toBe('2027-03-30');
  });

  it('atravessa a virada de mês e de ano', () => {
    expect(addDaysToDate('2027-01-31', 1)).toBe('2027-02-01');
    expect(addDaysToDate('2026-12-31', 1)).toBe('2027-01-01');
  });

  it('respeita o ano bissexto', () => {
    expect(addDaysToDate('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDaysToDate('2027-02-28', 1)).toBe('2027-03-01');
  });

  it('aceita dias negativos e zero', () => {
    expect(addDaysToDate('2027-03-01', -1)).toBe('2027-02-28');
    expect(addDaysToDate('2027-01-05', 0)).toBe('2027-01-05');
  });
});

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
