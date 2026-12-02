import { afterEach, describe, expect, it } from 'vitest';
import { chooseLocale, setLocale, t } from '../src/i18n';
import { en } from '../src/locales/en';
import { es } from '../src/locales/es';
import { describeDeath } from '../src/game/deathLabels';
import { itemEntries } from '../src/game/howToPlay';
import { defaultName } from '../src/game/localSetup';
import { botName } from '../src/network/roomLogic';
import { AUTOMATIC_ITEMS, LEVELS, WEAPON_ITEMS } from '../src/types/game';

const holes = (text: string): string[] => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]!).sort();

describe('languages', () => {
  afterEach(() => setLocale('en'));

  it('Spanish has the keys of English, in the same order, with the same {values}', () => {
    expect(Object.keys(es)).toEqual(Object.keys(en));
    for (const key of Object.keys(en) as (keyof typeof en)[]) {
      expect(es[key].trim(), key).not.toBe('');
      expect(en[key].trim(), key).not.toBe('');
      expect(holes(es[key]), key).toEqual(holes(en[key]));
      // Markup only in the card's texts
      if (!key.startsWith('howto.')) expect(/[<>]/.test(en[key] + es[key]), key).toBe(false);
    }
  });

  it('every item and level has a name, and every item a line', () => {
    const keys = new Set(Object.keys(en));
    for (const item of [...AUTOMATIC_ITEMS, ...WEAPON_ITEMS]) {
      expect(keys.has(`item.${item.sprite}`), item.sprite).toBe(true);
      expect(keys.has(`item.${item.sprite}.line`), item.sprite).toBe(true);
    }
    for (const level of LEVELS) expect(keys.has(`level.${level.id}`), level.id).toBe(true);
  });

  it('chooses the address, then the stored choice, then the browser, then English', () => {
    expect(chooseLocale('es', 'en', ['en-US'])).toBe('es');
    expect(chooseLocale(null, 'es', ['en-US'])).toBe('es');
    expect(chooseLocale('fr', null, ['ca', 'es-ES', 'en'])).toBe('es');
    expect(chooseLocale(null, 'xx', ['en-GB', 'es'])).toBe('en');
    expect(chooseLocale(null, null, ['de', 'fr'])).toBe('en');
    expect(chooseLocale(null, null, [])).toBe('en');
  });

  it('puts values into the text', () => {
    expect(t('round.title', { n: 3 })).toBe('ROUND 3');
    setLocale('es');
    expect(t('round.title', { n: 3 })).toBe('RONDA 3');
    expect(t('lobby.spectators', { n: 1, max: 8 })).toBe('Espectadores (1/8)');
  });

  it('speaks like the original in Spanish', () => {
    setLocale('es');
    expect(defaultName('ffa', 3)).toBe('Amarillo');
    expect(botName('ffa', 0)).toBe('Bot Rojo');
    expect(describeDeath('bomb', 'Ana', false, false)).toBe('se comió la bomba H de Ana');
    const names = [...itemEntries().automatic, ...itemEntries().weapons].map(e => e.name);
    expect(names).toEqual(expect.arrayContaining(['Cruces', 'Escudo', 'Borrador', 'Controles Trastornados', 'Rapidez', 'Lentitud',
      'Tiros', 'Fusil', 'Ametralladora', 'Bomba H', 'Cerrar Bordes', 'Escopeta', 'Velocidad']));
    expect(itemEntries().weapons.find(e => e.sprite === 'glock')!.amount).toBe('20 tiros');
  });
});
