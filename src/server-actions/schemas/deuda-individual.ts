import { validacionesComunes } from '@/literals';
import {
  deudaSchema as altaCompartida,
  editarDeudaSchema as editarCompartida,
  eliminarDeudaSchema as eliminarCompartida,
  cobrarDeudaSchema as cobrarCompartida,
  deshacerCobroDeudaSchema as deshacerCompartida,
} from './deuda';

/**
 * Esquemas del ÁREA INDIVIDUAL: mismos campos que la conjunta, pero `.strict()`
 * para que un `usuarioId` enviado por el cliente sea rechazado y no pueda
 * cambiar el dueño de la deuda. El dueño sale SIEMPRE de la sesión.
 */
export const deudaIndividualSchema = altaCompartida.strict(
  validacionesComunes.campoNoPermitido,
);

export const editarDeudaIndividualSchema = editarCompartida.strict(
  validacionesComunes.campoNoPermitido,
);

export const eliminarDeudaIndividualSchema = eliminarCompartida.strict(
  validacionesComunes.campoNoPermitido,
);

export const cobrarDeudaIndividualSchema = cobrarCompartida.strict(
  validacionesComunes.campoNoPermitido,
);

export const deshacerCobroDeudaIndividualSchema = deshacerCompartida.strict(
  validacionesComunes.campoNoPermitido,
);
