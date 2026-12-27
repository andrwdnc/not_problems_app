import { describe, it, expect, vi, beforeEach } from 'vitest';
import { aportacionErrores, authErrores } from '@/literals';

// Núcleo de los tests: las acciones conjuntas orquestan (sesión -> esquema
// -> core/repositorio -> auditoría -> revalidación). Los límites con I/O se
// mockean; las reglas puras (cálculo de importe_aportado) se ejecutan REALES.
const {
  getCurrentUserIdMock,
  sueldoCoreMock,
  mesActualMock,
  actualizarPresupuestoMock,
  auditarMovimientoMock,
  revalidatePathMock,
} = vi.hoisted(() => ({
  getCurrentUserIdMock: vi.fn(),
  sueldoCoreMock: vi.fn(),
  mesActualMock: vi.fn(),
  actualizarPresupuestoMock: vi.fn(),
  auditarMovimientoMock: vi.fn(),
  revalidatePathMock: vi.fn(),
}));

vi.mock('@/server/auth', () => ({ getCurrentUserId: getCurrentUserIdMock }));
vi.mock('@/infrastructure/audit/auditarMovimiento', () => ({
  auditarMovimiento: auditarMovimientoMock,
}));
vi.mock('next/cache', () => ({ revalidatePath: revalidatePathMock }));
vi.mock('./aportaciones-core', () => ({
  fijarSueldoCore: sueldoCoreMock,
}));
vi.mock('./queries', () => ({
  obtenerMesActual: mesActualMock,
}));
vi.mock('./repositories', () => ({
  aportacionRepository: {},
  mesRepository: {
    actualizarPresupuesto: actualizarPresupuestoMock,
    fijarPresupuestoSiNulo: vi.fn(),
  },
}));

import { editarPresupuesto, editarSueldo } from './aportaciones-actions';

const mesId = '123e4567-e89b-12d3-a456-426614174000';
const usuarioId = '123e4567-e89b-12d3-a456-426614174001';

describe('editarSueldo (cuenta conjunta)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('sin sesión devuelve noAutenticado sin persistir', async () => {
    getCurrentUserIdMock.mockResolvedValue(null);

    const resultado = await editarSueldo({
      mesId,
      usuarioId,
      sueldo: '2500',
    });

    expect(resultado).toEqual({ ok: false, error: authErrores.noAutenticado });
    expect(sueldoCoreMock).not.toHaveBeenCalled();
  });

  it('rechaza editar un mes que no es el actual', async () => {
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
    mesActualMock.mockResolvedValue({ id: 'otro-mes-id' });

    const resultado = await editarSueldo({
      mesId,
      usuarioId,
      sueldo: '2500',
    });

    expect(resultado).toEqual({
      ok: false,
      error: aportacionErrores.mesNoEncontrado,
    });
    expect(sueldoCoreMock).not.toHaveBeenCalled();
  });

  it('edita el sueldo del mes actual con permiso de edición y recalcula importe_aportado', async () => {
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
    mesActualMock.mockResolvedValue({ id: mesId });
    sueldoCoreMock.mockResolvedValue({
      ok: true,
      data: { id: 'a1', sueldo: 300000, importeAportado: 90000 },
    });

    const resultado = await editarSueldo({
      mesId,
      usuarioId,
      sueldo: '3000',
    });

    expect(resultado.ok).toBe(true);
    // Se llama al core con permitirEdicion = true.
    expect(sueldoCoreMock).toHaveBeenCalledWith(
      usuarioId,
      usuarioId,
      { mesId, sueldo: 300000 },
      true,
    );
    // Revalida las pantallas que muestran el sueldo y el importe aportado.
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/inicio');
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/aportar');
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/historico');
  });

  it('sobrescribe importe_aportado al editar un sueldo que ya tenía importe', async () => {
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
    mesActualMock.mockResolvedValue({ id: mesId });
    // Sueldo viejo 200000 con importe 60000 (30 %). Nuevo sueldo 300000 ->
    // importe 90000.
    sueldoCoreMock.mockResolvedValue({
      ok: true,
      data: { id: 'a1', sueldo: 300000, importeAportado: 90000 },
    });

    const resultado = await editarSueldo({
      mesId,
      usuarioId,
      sueldo: '3000',
    });

    expect(resultado.ok).toBe(true);
    expect(sueldoCoreMock).toHaveBeenCalledWith(
      usuarioId,
      usuarioId,
      { mesId, sueldo: 300000 },
      true,
    );
  });

  it('rechaza sueldo no positivo con el literal de la conjunta', async () => {
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
    mesActualMock.mockResolvedValue({ id: mesId });

    const resultado = await editarSueldo({
      mesId,
      usuarioId,
      sueldo: '0',
    });

    expect(resultado.ok).toBe(false);
    if (!resultado.ok) {
      expect(resultado.error).toContain(aportacionErrores.sueldoPositivo);
    }
    expect(sueldoCoreMock).not.toHaveBeenCalled();
  });
});

describe('editarPresupuesto (cuenta conjunta)', () => {
  const mesAnterior = { id: mesId, presupuesto: 40000 };
  const actualizado = { id: mesId, presupuesto: 50000 };

  beforeEach(() => {
    vi.clearAllMocks();
    getCurrentUserIdMock.mockResolvedValue(usuarioId);
    mesActualMock.mockResolvedValue(mesAnterior);
    actualizarPresupuestoMock.mockResolvedValue(actualizado);
  });

  it('sin sesión devuelve noAutenticado sin persistir', async () => {
    getCurrentUserIdMock.mockResolvedValue(null);

    const resultado = await editarPresupuesto({
      mesId,
      presupuesto: '500',
    });

    expect(resultado).toEqual({ ok: false, error: authErrores.noAutenticado });
    expect(actualizarPresupuestoMock).not.toHaveBeenCalled();
  });

  it('rechaza editar un mes que no es el actual', async () => {
    mesActualMock.mockResolvedValue({ id: 'otro-mes-id' });

    const resultado = await editarPresupuesto({
      mesId,
      presupuesto: '500',
    });

    expect(resultado).toEqual({
      ok: false,
      error: aportacionErrores.mesNoEncontrado,
    });
    expect(actualizarPresupuestoMock).not.toHaveBeenCalled();
    expect(auditarMovimientoMock).not.toHaveBeenCalled();
  });

  it('edita el presupuesto del mes actual, audita y revalida', async () => {
    const resultado = await editarPresupuesto({
      mesId,
      presupuesto: '500',
    });

    expect(resultado).toEqual({ ok: true, data: actualizado });
    expect(actualizarPresupuestoMock).toHaveBeenCalledWith(
      mesId,
      50000,
      usuarioId,
    );
    expect(auditarMovimientoMock).toHaveBeenCalledWith({
      usuarioId,
      entidad: 'meses',
      entidadId: mesId,
      accion: 'editar',
      valorAnterior: mesAnterior,
      valorNuevo: actualizado,
    });
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/inicio');
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/aportar');
    expect(revalidatePathMock).toHaveBeenCalledWith('/conjunta/historico');
  });

  it('rechaza un presupuesto no positivo con el literal de la conjunta', async () => {
    const resultado = await editarPresupuesto({
      mesId,
      presupuesto: '0',
    });

    expect(resultado).toEqual({
      ok: false,
      error: aportacionErrores.presupuestoPositivo,
    });
    expect(actualizarPresupuestoMock).not.toHaveBeenCalled();
  });

  it('devuelve mesNoEncontrado si la actualización no devuelve fila', async () => {
    actualizarPresupuestoMock.mockResolvedValue(null);

    const resultado = await editarPresupuesto({
      mesId,
      presupuesto: '500',
    });

    expect(resultado).toEqual({
      ok: false,
      error: aportacionErrores.mesNoEncontrado,
    });
    expect(auditarMovimientoMock).not.toHaveBeenCalled();
  });
});
