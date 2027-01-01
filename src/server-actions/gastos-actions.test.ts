import { beforeEach, describe, expect, it, vi } from 'vitest';
import { authErrores, gastosErrores } from '@/literals';

const {
  getCurrentUserIdMock,
  findOrCreateMock,
  gastoCreateMock,
  auditarMovimientoMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  getCurrentUserIdMock: vi.fn(),
  findOrCreateMock: vi.fn(),
  gastoCreateMock: vi.fn(),
  auditarMovimientoMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock('@/server/auth', () => ({ getCurrentUserId: getCurrentUserIdMock }));
vi.mock('@/infrastructure/audit/auditarMovimiento', () => ({
  auditarMovimiento: auditarMovimientoMock,
}));
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }));
vi.mock('./repositories', () => ({
  gastoRepository: { create: gastoCreateMock },
  mesRepository: { findOrCreate: findOrCreateMock },
  pagoPrevistoRepository: { marcarPagado: vi.fn() },
}));

import { crearGasto } from './gastos-actions';

const mesId = '123e4567-e89b-12d3-a456-426614174000';
const usuarioId = '123e4567-e89b-12d3-a456-426614174001';

function inputConFecha(fechaGasto: string) {
  return {
    mesId,
    categoria: 'Ocio',
    detalle: 'Cine',
    importe: '12,50',
    fechaGasto,
    esRecurrente: false,
  };
}

describe('crearGasto (ventana de edición)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
  });

  it('rechaza un mes congelado sin crear el mes ni el gasto', async () => {
    const resultado = await crearGasto(inputConFecha('2020-01-01'));

    expect(resultado).toEqual({
      ok: false,
      error: gastosErrores.mesCongeladoNuevos,
    });
    // La comprobación ocurre ANTES de findOrCreate: no debe materializarse un
    // registro de mes como efecto colateral de un alta rechazada.
    expect(findOrCreateMock).not.toHaveBeenCalled();
    expect(gastoCreateMock).not.toHaveBeenCalled();
    expect(auditarMovimientoMock).not.toHaveBeenCalled();
  });

  it('permite altas nuevas en el mes anterior', async () => {
    const hoy = new Date();
    const anterior = new Date(hoy.getFullYear(), hoy.getMonth() - 1, 1);
    const anio = anterior.getFullYear();
    const mes = anterior.getMonth() + 1;
    const fecha = `${anio}-${String(mes).padStart(2, '0')}-10`;
    findOrCreateMock.mockResolvedValue({
      mes: { id: mesId, anio, mes },
      creado: false,
    });
    gastoCreateMock.mockResolvedValue({
      id: 'g1',
      mesId,
      categoria: 'Ocio',
      detalle: 'Cine',
      importe: 1250,
      fechaGasto: fecha,
      esRecurrente: false,
      gastoRecurrenteOrigenId: null,
      creadoPor: usuarioId,
      fechaCreacion: new Date(),
    });

    const resultado = await crearGasto(inputConFecha(fecha));

    expect(resultado.ok).toBe(true);
    expect(findOrCreateMock).toHaveBeenCalledWith({ anio, mes });
    expect(gastoCreateMock).toHaveBeenCalledTimes(1);
  });

  it('sin sesión devuelve noAutenticado', async () => {
    getCurrentUserIdMock.mockResolvedValue(null);

    const resultado = await crearGasto(inputConFecha('2026-01-01'));

    expect(resultado).toEqual({ ok: false, error: authErrores.noAutenticado });
    expect(gastoCreateMock).not.toHaveBeenCalled();
  });
});
