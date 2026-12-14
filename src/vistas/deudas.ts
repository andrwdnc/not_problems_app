import { formatShortDate } from '@/lib/formatters/date';
import { ordenarDeudas, resumenDeudas } from '@/domain/rules/Deudas';
import type { Deuda } from '@/domain/entities';
import type { VarianteCuenta } from '@/lib/cuenta';

/**
 * MODELO DE VISTA del bloque de DEUDAS.
 *
 * Las deudas NO participan en el balance mensual: este modelo solo alimenta el
 * bloque informativo de la pantalla de Gastos. Las fechas llegan ya formateadas
 * para que el componente no tenga que saber nada del dominio.
 */
export interface DeudaVista {
  id: string;
  deudor: string;
  detalle: string;
  /** Importe en céntimos; la UI lo formatea con `formatCurrency`. */
  importe: number;
  /** ISO para el formulario de edición. */
  fechaDeuda: string;
  /** Fecha de deuda formateada ("08/08/2026"). */
  fechaDeudaTexto: string;
  fechaPago: string | null;
  /** Fecha de cobro formateada, o `null` si sigue pendiente. */
  fechaPagoTexto: string | null;
  cobrada: boolean;
}

export interface DeudasVista {
  /** Pendientes primero (más antiguas antes) y cobradas después. */
  deudas: DeudaVista[];
  pendientes: DeudaVista[];
  cobradas: DeudaVista[];
  /** Total pendiente en céntimos. */
  totalPendiente: number;
  /** Total cobrado en céntimos. */
  totalCobrado: number;
  numeroPendientes: number;
}

/** Vista de la página de gestión de deudas (`/[cuenta]/gastos/deudas`). */
export interface VistaGestionDeudas {
  variante: VarianteCuenta;
  deudas: DeudasVista;
}

function aDeudaVista(deuda: Deuda): DeudaVista {
  const cobrada = deuda.fechaPago !== null;
  return {
    id: deuda.id,
    deudor: deuda.deudor,
    detalle: deuda.detalle,
    importe: deuda.importe,
    fechaDeuda: deuda.fechaDeuda,
    fechaDeudaTexto: formatShortDate(deuda.fechaDeuda),
    fechaPago: deuda.fechaPago,
    fechaPagoTexto: deuda.fechaPago ? formatShortDate(deuda.fechaPago) : null,
    cobrada,
  };
}

/**
 * Deriva el bloque completo a partir de las deudas del área. El orden es el de
 * la regla pura `ordenarDeudas` (pendientes antiguas primero; cobradas
 * recientes primero), y los totales también salen de la regla.
 */
export function mapearDeudasVista(deudas: Deuda[]): DeudasVista {
  const ordenadas = ordenarDeudas(deudas).map(aDeudaVista);
  const resumen = resumenDeudas(deudas);

  return {
    deudas: ordenadas,
    pendientes: ordenadas.filter((d) => !d.cobrada),
    cobradas: ordenadas.filter((d) => d.cobrada),
    totalPendiente: resumen.pendiente,
    totalCobrado: resumen.cobrado,
    numeroPendientes: resumen.numeroPendientes,
  };
}
