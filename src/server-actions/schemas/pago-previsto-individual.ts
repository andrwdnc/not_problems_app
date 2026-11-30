import { z } from 'zod';
import { validacionesComunes } from '@/literals';
import {
  pagoPrevistoSchema as altaCompartida,
  editarPagoPrevistoSchema as editarCompartido,
  eliminarPagoPrevistoSchema as eliminarCompartido,
  marcarPagadoPagoPrevistoSchema as pagarCompartido,
} from './pago-previsto';

export const pagoPrevistoIndividualSchema = altaCompartida.strict(
  validacionesComunes.campoNoPermitido,
);

export const editarPagoPrevistoIndividualSchema =
  editarCompartido.strict(validacionesComunes.campoNoPermitido);

export const eliminarPagoPrevistoIndividualSchema =
  eliminarCompartido.strict(validacionesComunes.campoNoPermitido);

export const marcarPagadoPagoPrevistoIndividualSchema =
  pagarCompartido.strict(validacionesComunes.campoNoPermitido);
