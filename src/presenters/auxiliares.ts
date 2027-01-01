import { ventanaEdicionGastos } from '@/domain/rules/VentanaEdicionGastos';
import { gastoForm } from '@/literals';

/**
 * Auxiliares compartidos por los dos adaptadores de contexto. Solo viven aquí
 * las derivaciones que las DOS áreas calculan con la MISMA regla pura y los
 * mismos rótulos: lo que cambia por área (rotulos, repositorios) va en cada
 * adaptador.
 */

/**
 * Aviso de gasto mensual congelado según la fecha del gasto (regla §5.4), o
 * `null` si todavía es editable. La fecha del gasto, no la de registro, es la
 * que decide a qué mes pertenece.
 */
export function avisoCongeladoDe(fechaGasto: string): string | null {
  const [anio, mes] = fechaGasto.split('-').map(Number);
  const ventana = ventanaEdicionGastos({
    hoy: new Date(),
    anioGasto: anio,
    mesGasto: mes,
  });
  return ventana.puedeEditar ? null : gastoForm.gastoCongelado;
}

/**
 * Fecha inicial y límites del input de fecha cuando el alta se abre desde el
 * detalle de un mes concreto. La fecha inicial conserva el día de hoy si cabe
 * en ese mes (p. ej. 31 en un mes de 30 días se ajusta a 30).
 */
export function fechasAltaEnMes(
  anio: number,
  mes: number,
): { fechaInicial: string; fechaMin: string; fechaMax: string } {
  const ultimoDia = new Date(anio, mes, 0).getDate();
  const diaInicial = Math.min(new Date().getDate(), ultimoDia);
  const prefijo = `${anio}-${String(mes).padStart(2, '0')}`;
  const dia = (n: number) => `${prefijo}-${String(n).padStart(2, '0')}`;
  return {
    fechaInicial: dia(diaInicial),
    fechaMin: dia(1),
    fechaMax: dia(ultimoDia),
  };
}
