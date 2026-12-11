import { describe, expect, it } from 'vitest';
import {
  esFechaCivilValida,
  estaCobrada,
  ordenarDeudas,
  resumenDeudas,
} from './Deudas';

const deuda = (
  id: string,
  importe: number,
  fechaDeuda: string,
  fechaPago: string | null = null,
) => ({ id, importe, fechaDeuda, fechaPago });

describe('estaCobrada', () => {
  it('se deriva exclusivamente de fechaPago', () => {
    expect(estaCobrada({ fechaPago: null })).toBe(false);
    expect(estaCobrada({ fechaPago: '2027-01-10' })).toBe(true);
  });
});

describe('resumenDeudas', () => {
  it('separa pendiente y cobrado sin mezclar importes', () => {
    const resumen = resumenDeudas([
      deuda('a', 800, '2026-08-08'),
      deuda('b', 1600, '2026-12-02'),
      deuda('c', 500, '2026-07-01', '2026-07-02'),
    ]);

    expect(resumen).toEqual({
      pendiente: 2400,
      cobrado: 500,
      numeroPendientes: 2,
    });
  });

  it('sin deudas devuelve todo a cero', () => {
    expect(resumenDeudas([])).toEqual({
      pendiente: 0,
      cobrado: 0,
      numeroPendientes: 0,
    });
  });
});

describe('ordenarDeudas', () => {
  it('pone primero las pendientes, de la más antigua a la más nueva', () => {
    const ordenadas = ordenarDeudas([
      deuda('nueva', 100, '2026-12-02'),
      deuda('cobrada', 100, '2026-01-01', '2026-02-01'),
      deuda('antigua', 100, '2026-08-08'),
    ]);

    expect(ordenadas.map((d) => d.id)).toEqual(['antigua', 'nueva', 'cobrada']);
  });

  it('ordena las cobradas por fecha de cobro descendente', () => {
    const ordenadas = ordenarDeudas([
      deuda('enero', 100, '2026-01-01', '2027-01-10'),
      deuda('diciembre', 100, '2026-01-01', '2026-12-20'),
    ]);

    expect(ordenadas.map((d) => d.id)).toEqual(['enero', 'diciembre']);
  });

  it('no muta el array original', () => {
    const original = [
      deuda('b', 100, '2026-12-02'),
      deuda('a', 100, '2026-08-08'),
    ];
    ordenarDeudas(original);
    expect(original.map((d) => d.id)).toEqual(['b', 'a']);
  });
});

describe('esFechaCivilValida', () => {
  it('acepta fechas reales del calendario', () => {
    expect(esFechaCivilValida('2026-08-08')).toBe(true);
    expect(esFechaCivilValida('2024-02-29')).toBe(true);
  });

  it('rechaza formatos y días inexistentes', () => {
    expect(esFechaCivilValida('08/08/2026')).toBe(false);
    expect(esFechaCivilValida('2026-2-8')).toBe(false);
    expect(esFechaCivilValida('2026-02-30')).toBe(false);
    expect(esFechaCivilValida('2026-13-01')).toBe(false);
    expect(esFechaCivilValida('')).toBe(false);
  });
});
