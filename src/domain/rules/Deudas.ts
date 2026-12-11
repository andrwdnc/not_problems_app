/**
 * DEUDAS: dinero que te deben, con su fecha de origen y su fecha de cobro.
 *
 * No son contabilidad mensual: no tienen `mes_id`, no descuentan del
 * presupuesto ni aparecen en el histórico de meses. Esta regla solo conoce el
 * estado derivado de `fechaPago` y los totales del bloque.
 *
 * Sin dependencias de Next.js ni de Drizzle.
 */

/** Campos mínimos que necesita la regla para clasificar y totalizar. */
export interface DeudaParaRegla {
  /** Importe en céntimos enteros. */
  importe: number;
  /** Fecha de origen en ISO (`YYYY-MM-DD`). */
  fechaDeuda: string;
  /** Fecha de cobro en ISO; `null` = pendiente. */
  fechaPago: string | null;
}

/** Una deuda está cobrada si tiene fecha de pago; el estado no se guarda aparte. */
export function estaCobrada(deuda: Pick<DeudaParaRegla, 'fechaPago'>): boolean {
  return deuda.fechaPago !== null;
}

/**
 * Orden del bloque: primero las pendientes, de la más antigua a la más nueva
 * (lo que más tiempo lleva sin cobrarse es lo que conviene recordar antes); y
 * después las cobradas, de la más reciente a la más antigua.
 */
export function ordenarDeudas<T extends DeudaParaRegla>(deudas: T[]): T[] {
  return deudas.slice().sort((a, b) => {
    const aCobrada = estaCobrada(a);
    const bCobrada = estaCobrada(b);

    if (aCobrada !== bCobrada) return aCobrada ? 1 : -1;

    if (!aCobrada) {
      return a.fechaDeuda.localeCompare(b.fechaDeuda);
    }
    return (b.fechaPago as string).localeCompare(a.fechaPago as string);
  });
}

export interface ResumenDeudas {
  /** Suma de las deudas pendientes, en céntimos. */
  pendiente: number;
  /** Suma de las deudas cobradas, en céntimos. */
  cobrado: number;
  /** Número de deudas pendientes. */
  numeroPendientes: number;
}

/** Totales del bloque de deudas. */
export function resumenDeudas(deudas: DeudaParaRegla[]): ResumenDeudas {
  return deudas.reduce<ResumenDeudas>(
    (acc, deuda) => {
      if (estaCobrada(deuda)) {
        acc.cobrado += deuda.importe;
      } else {
        acc.pendiente += deuda.importe;
        acc.numeroPendientes += 1;
      }
      return acc;
    },
    { pendiente: 0, cobrado: 0, numeroPendientes: 0 },
  );
}

/**
 * ¿Es una fecha civil ISO válida? El regex por sí solo acepta `2026-02-30`;
 * esta comprobación reconstruye la fecha en UTC y exige que no se haya
 * normalizado, para que un día inexistente no acabe guardado como otro.
 */
export function esFechaCivilValida(fecha: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) return false;

  const [anio, mes, dia] = fecha.split('-').map(Number);
  if (mes < 1 || mes > 12 || dia < 1 || dia > 31) return false;

  const reconstruida = new Date(Date.UTC(anio, mes - 1, dia));
  return (
    reconstruida.getUTCFullYear() === anio &&
    reconstruida.getUTCMonth() === mes - 1 &&
    reconstruida.getUTCDate() === dia
  );
}
