import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { editarGasto } from '@/server-actions/gastos-actions';
import { editarGastoIndividual } from '@/server-actions/individual-actions';

const push = vi.fn();
const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ push, refresh }),
}));

vi.mock('@/server-actions/gastos-actions', () => ({
  editarGasto: vi.fn(),
  eliminarGasto: vi.fn(),
}));

vi.mock('@/server-actions/individual-actions', () => ({
  editarGastoIndividual: vi.fn(),
  eliminarGastoIndividual: vi.fn(),
}));

import { EditarGastoForm } from '@/components/features/EditarGastoForm';

const gasto = {
  id: 'g1',
  categoria: 'Vivienda' as const,
  detalle: 'Alquiler',
  importe: 90000,
  fechaGasto: '2026-12-01',
  esRecurrente: false,
};

describe('EditarGastoForm', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('cambiar de categoría no envía el formulario', () => {
    render(<EditarGastoForm gasto={gasto} />);

    // REGRESIÓN: los chips sin type="button" actuaban como submit dentro del
    // formulario y guardaban el gasto al cambiar de categoría.
    fireEvent.click(screen.getByRole('button', { name: 'Ocio' }));
    fireEvent.click(screen.getByRole('button', { name: 'Viajes' }));

    expect(editarGasto).not.toHaveBeenCalled();
    expect(editarGastoIndividual).not.toHaveBeenCalled();
  });

  it('ignora un segundo envío mientras la petición está en vuelo', async () => {
    vi.mocked(editarGasto).mockImplementation(() => new Promise(() => {}));
    render(<EditarGastoForm gasto={gasto} />);

    const formulario = screen
      .getByRole('button', { name: /Guardar/ })
      .closest('form')!;
    fireEvent.submit(formulario);
    fireEvent.submit(formulario);

    await waitFor(() => {
      expect(editarGasto).toHaveBeenCalledTimes(1);
    });
  });
});
