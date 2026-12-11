import { describe, expect, it } from 'vitest';
import { mapearDeudasVista } from './deudas';
import type { Deuda } from '@/domain/entities';

const deuda = (
  id: string,
  deudor: string,
  importe: number,
  fechaDeuda: string,
  fechaPago: string | null = null,
): Deuda => ({
  id,
  usuarioId: null,
  deudor,
  detalle: 'Detalle',
  importe,
  fechaDeuda,
  fechaPago,
  creadoPor: 'u1',
  fechaCreacion: new Date('2026-01-01T00:00:00.000Z'),
});

describe('mapearDeudasVista', () => {
  it('separa pendientes y cobradas y calcula los totales', () => {
    const vista = mapearDeudasVista([
      deuda('a', 'Dani', 800, '2026-08-08'),
      deuda('b', 'Laura', 1600, '2026-12-02'),
      deuda('c', 'Ana', 500, '2026-07-01', '2026-07-02'),
    ]);

    expect(vista.pendientes.map((d) => d.deudor)).toEqual(['Dani', 'Laura']);
    expect(vista.cobradas.map((d) => d.deudor)).toEqual(['Ana']);
    expect(vista.totalPendiente).toBe(2400);
    expect(vista.totalCobrado).toBe(500);
    expect(vista.numeroPendientes).toBe(2);
  });

  it('formatea las fechas de deuda y de cobro para la UI', () => {
    const [pendiente] = mapearDeudasVista([
      deuda('a', 'Dani', 800, '2026-08-08'),
    ]).pendientes;

    expect(pendiente.fechaDeudaTexto).toBe('08/08/2026');
    expect(pendiente.fechaPagoTexto).toBeNull();
    expect(pendiente.cobrada).toBe(false);
  });

  it('marca como cobrada una deuda con fecha de pago', () => {
    const [cobrada] = mapearDeudasVista([
      deuda('c', 'Ana', 500, '2026-08-08', '2027-01-10'),
    ]).cobradas;

    expect(cobrada.cobrada).toBe(true);
    expect(cobrada.fechaPagoTexto).toBe('10/01/2027');
  });
});
