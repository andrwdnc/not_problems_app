import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hoyISO } from '@/lib/formatters/date';
import { deudas as L, dialogo } from '@/literals';
import type { DeudaVista, DeudasVista } from '@/vistas/deudas';

const refresh = vi.fn();
vi.mock('next/navigation', () => ({
  useRouter: () => ({ refresh }),
}));

vi.mock('@/server-actions/deudas-actions', () => ({
  crearDeuda: vi.fn(),
  editarDeuda: vi.fn(),
  cobrarDeuda: vi.fn(),
  deshacerCobroDeuda: vi.fn(),
  eliminarDeuda: vi.fn(),
  crearDeudaIndividual: vi.fn(),
  editarDeudaIndividual: vi.fn(),
  cobrarDeudaIndividual: vi.fn(),
  deshacerCobroDeudaIndividual: vi.fn(),
  eliminarDeudaIndividual: vi.fn(),
}));

import {
  cobrarDeuda,
  cobrarDeudaIndividual,
  crearDeuda,
  eliminarDeuda,
  deshacerCobroDeuda,
} from '@/server-actions/deudas-actions';
import { DeudasPendientes } from '@/components/features/DeudasPendientes';

function fila(
  id: string,
  deudor: string,
  detalle: string,
  importe: number,
  fechaDeuda: string,
  fechaPago: string | null,
): DeudaVista {
  return {
    id,
    deudor,
    detalle,
    importe,
    fechaDeuda,
    fechaDeudaTexto: '08/08/2026',
    fechaPago,
    fechaPagoTexto: fechaPago ? '10/01/2027' : null,
    cobrada: fechaPago !== null,
  };
}

function vista(
  pendientes: DeudaVista[],
  cobradas: DeudaVista[] = [],
): DeudasVista {
  return {
    deudas: [...pendientes, ...cobradas],
    pendientes,
    cobradas,
    totalPendiente: pendientes.reduce((t, d) => t + d.importe, 0),
    totalCobrado: cobradas.reduce((t, d) => t + d.importe, 0),
    numeroPendientes: pendientes.length,
  };
}

const PENDIENTE = fila('p1', 'Dani', 'Kebab', 800, '2026-08-08', null);
const COBRADA = fila('c1', 'Laura', 'Cine', 1600, '2026-01-01', '2027-01-10');

describe('DeudasPendientes', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('muestra las pendientes con su importe y total', () => {
    render(<DeudasPendientes deudas={vista([PENDIENTE])} variante="conjunta" />);

    expect(screen.getByText('Dani · Kebab')).toBeInTheDocument();
    expect(screen.getByText(L.debeDesde('08/08/2026'))).toBeInTheDocument();
    expect(screen.getAllByText(/8,00/).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByText(L.pendientes(1))).toBeInTheDocument();
  });

  it('avisa cuando no hay ninguna deuda', () => {
    render(<DeudasPendientes deudas={vista([])} variante="conjunta" />);

    expect(screen.getByText(L.sinPendientes)).toBeInTheDocument();
  });

  it('apunta una deuda nueva con la fecha de hoy por defecto', async () => {
    vi.mocked(crearDeuda).mockResolvedValue({ ok: true, data: {} as never });
    render(<DeudasPendientes deudas={vista([])} variante="conjunta" />);

    fireEvent.click(screen.getByRole('button', { name: L.nueva }));
    fireEvent.change(screen.getByLabelText(L.deudor), {
      target: { value: 'Dani' },
    });
    fireEvent.change(screen.getByLabelText(L.detalle), {
      target: { value: 'Kebab' },
    });
    fireEvent.change(screen.getByLabelText(L.importe), {
      target: { value: '8,00' },
    });
    fireEvent.click(screen.getByText(L.guardar));

    await waitFor(() =>
      expect(crearDeuda).toHaveBeenCalledWith({
        deudor: 'Dani',
        detalle: 'Kebab',
        importe: '8,00',
        fechaDeuda: hoyISO(),
      }),
    );
    expect(refresh).toHaveBeenCalled();
  });

  it('cobra una deuda pendiente con la fecha local de hoy', async () => {
    vi.mocked(cobrarDeuda).mockResolvedValue({ ok: true, data: {} as never });
    render(<DeudasPendientes deudas={vista([PENDIENTE])} variante="conjunta" />);

    fireEvent.click(screen.getByText(L.cobrar));

    await waitFor(() =>
      expect(cobrarDeuda).toHaveBeenCalledWith({
        id: 'p1',
        fechaPago: hoyISO(),
      }),
    );
    expect(cobrarDeudaIndividual).not.toHaveBeenCalled();
  });

  it('delega en la acción individual en el área individual', async () => {
    vi.mocked(cobrarDeudaIndividual).mockResolvedValue({
      ok: true,
      data: {} as never,
    });
    render(
      <DeudasPendientes deudas={vista([PENDIENTE])} variante="individual" />,
    );

    fireEvent.click(screen.getByText(L.cobrar));

    await waitFor(() =>
      expect(cobrarDeudaIndividual).toHaveBeenCalledWith({
        id: 'p1',
        fechaPago: hoyISO(),
      }),
    );
    expect(cobrarDeuda).not.toHaveBeenCalled();
  });

  it('pliega las cobradas y permite deshacer el cobro', async () => {
    vi.mocked(deshacerCobroDeuda).mockResolvedValue({
      ok: true,
      data: {} as never,
    });
    render(
      <DeudasPendientes
        deudas={vista([PENDIENTE], [COBRADA])}
        variante="conjunta"
      />,
    );

    expect(screen.queryByText(L.cobradaEl('10/01/2027'))).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: L.cobradas(1) }));
    expect(screen.getByText(L.cobradaEl('10/01/2027'))).toBeInTheDocument();

    fireEvent.click(screen.getByText(L.deshacer));
    await waitFor(() =>
      expect(deshacerCobroDeuda).toHaveBeenCalledWith({ id: 'c1' }),
    );
  });

  it('elimina una deuda tras confirmar en el diálogo', async () => {
    vi.mocked(eliminarDeuda).mockResolvedValue({ ok: true, data: null });
    render(<DeudasPendientes deudas={vista([PENDIENTE])} variante="conjunta" />);

    fireEvent.click(screen.getByLabelText(L.eliminar));
    const dialogoAbierto = screen.getByRole('dialog');
    fireEvent.click(within(dialogoAbierto).getByText(dialogo.eliminar));

    await waitFor(() =>
      expect(eliminarDeuda).toHaveBeenCalledWith({ id: 'p1' }),
    );
  });
});
