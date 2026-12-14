import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { DeudasResumen } from '@/components/features/DeudasResumen';
import { deudas as L } from '@/literals';
import type { DeudaVista, DeudasVista } from '@/vistas/deudas';

function vista(numeroPendientes: number): DeudasVista {
  const pendientes: DeudaVista[] = Array.from(
    { length: numeroPendientes },
    (_, i) => ({
      id: `p${i}`,
      deudor: 'Dani',
      detalle: 'Kebab',
      importe: 800,
      fechaDeuda: '2026-08-08',
      fechaDeudaTexto: '08/08/2026',
      fechaPago: null,
      fechaPagoTexto: null,
      cobrada: false,
    }),
  );

  return {
    deudas: pendientes,
    pendientes,
    cobradas: [],
    totalPendiente: pendientes.reduce((t, d) => t + d.importe, 0),
    totalCobrado: 0,
    numeroPendientes,
  };
}

describe('DeudasResumen', () => {
  it('solo muestra el número de pendientes, no el detalle de cada deuda', () => {
    render(<DeudasResumen deudas={vista(2)} variante="conjunta" />);

    expect(screen.getByText(L.pendientes(2))).toBeInTheDocument();
    expect(screen.queryByText('Dani · Kebab')).not.toBeInTheDocument();
  });

  it('usa singular con una sola pendiente', () => {
    render(<DeudasResumen deudas={vista(1)} variante="conjunta" />);

    expect(screen.getByText('1 pendiente')).toBeInTheDocument();
  });

  it('enlaza a la gestión de deudas del área', () => {
    render(<DeudasResumen deudas={vista(2)} variante="individual" />);

    expect(screen.getByRole('link', { name: L.gestionar })).toHaveAttribute(
      'href',
      '/individual/gastos/deudas',
    );
  });

  it('avisa cuando no hay ninguna deuda', () => {
    render(<DeudasResumen deudas={vista(0)} variante="conjunta" />);

    expect(screen.getByText(L.sinPendientes)).toBeInTheDocument();
  });
});
