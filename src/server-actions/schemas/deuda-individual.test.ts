import { describe, expect, it } from 'vitest';
import {
  deudaIndividualSchema,
  editarDeudaIndividualSchema,
  cobrarDeudaIndividualSchema,
  deshacerCobroDeudaIndividualSchema,
  eliminarDeudaIndividualSchema,
} from './deuda-individual';
import { validacionesComunes } from '@/literals';

const payloadValido = {
  deudor: 'Dani',
  detalle: 'Kebab',
  importe: '8,00',
  fechaDeuda: '2026-08-08',
};

const ID = '123e4567-e89b-12d3-a456-426614174000';

function rechazaPorCampoNoPermitido(resultado: {
  success: boolean;
  error?: { issues: { message: string }[] };
}): boolean {
  return (
    !resultado.success &&
    (resultado.error?.issues.some(
      (i) => i.message === validacionesComunes.campoNoPermitido,
    ) ??
      false)
  );
}

// IA-1: el dueño de una deuda individual SOLO puede venir de la sesión.
describe('esquemas individuales de deudas', () => {
  it('acepta un alta válida', () => {
    expect(deudaIndividualSchema.safeParse(payloadValido).success).toBe(true);
  });

  it.each([
    ['alta', () => deudaIndividualSchema.safeParse({ ...payloadValido, usuarioId: 'x' })],
    [
      'edición',
      () =>
        editarDeudaIndividualSchema.safeParse({
          id: ID,
          ...payloadValido,
          usuarioId: 'x',
        }),
    ],
    [
      'cobro',
      () => cobrarDeudaIndividualSchema.safeParse({ id: ID, usuarioId: 'x' }),
    ],
    [
      'deshacer',
      () =>
        deshacerCobroDeudaIndividualSchema.safeParse({ id: ID, usuarioId: 'x' }),
    ],
    [
      'eliminar',
      () => eliminarDeudaIndividualSchema.safeParse({ id: ID, usuarioId: 'x' }),
    ],
  ])('REJECTA usuarioId del cliente en el %s', (_caso, ejecutar) => {
    expect(rechazaPorCampoNoPermitido(ejecutar())).toBe(true);
  });
});
