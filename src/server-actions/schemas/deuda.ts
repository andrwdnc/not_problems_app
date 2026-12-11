import { z } from 'zod';
import {
  importeDesdeCadena,
  esImporteValido,
} from '@/domain/value-objects/ImporteMoneda';
import { esFechaCivilValida } from '@/domain/rules/Deudas';
import { deudasValidaciones } from '@/literals';

/**
 * Fecha civil ISO (`YYYY-MM-DD`). El regex no basta: `esFechaCivilValida`
 * rechaza días que no existen (`2026-02-30`), que es lo que acabaría guardado
 * como otro día si solo se validara el formato.
 */
export const fechaDeudaSchema = z
  .string()
  .refine(esFechaCivilValida, deudasValidaciones.fechaInvalida);

// El usuario escribe euros ("8,00"); el dominio y la BD trabajan en céntimos.
const importeCentimos = z
  .string()
  .transform(importeDesdeCadena)
  .refine(esImporteValido, deudasValidaciones.importePositivo)
  .refine((v) => v > 0, deudasValidaciones.importePositivo);

export const deudaSchema = z.object({
  deudor: z
    .string()
    .trim()
    .min(1, deudasValidaciones.deudorObligatorio)
    .max(80, deudasValidaciones.deudorLargo),
  detalle: z
    .string()
    .trim()
    .min(1, deudasValidaciones.detalleObligatorio)
    .max(200, deudasValidaciones.detalleLargo),
  importe: importeCentimos,
  fechaDeuda: fechaDeudaSchema,
});

export const editarDeudaSchema = deudaSchema.extend({
  id: z.string().uuid(),
});

export const eliminarDeudaSchema = z.object({
  id: z.string().uuid(),
});

/**
 * El cobro es de un toque: la fecha la pone el cliente (su día local) o, si no
 * llega, se deriva de la fecha de la deuda en el servidor. No es un formulario
 * con selector, pero la fecha sigue siendo explícita para que una deuda de
 * agosto pueda constar cobrada en enero.
 */
export const cobrarDeudaSchema = z.object({
  id: z.string().uuid(),
  fechaPago: fechaDeudaSchema.optional(),
});

export const deshacerCobroDeudaSchema = z.object({
  id: z.string().uuid(),
});

export type DeudaInput = z.infer<typeof deudaSchema>;
export type EditarDeudaInput = z.infer<typeof editarDeudaSchema>;
export type CobrarDeudaInput = z.infer<typeof cobrarDeudaSchema>;
