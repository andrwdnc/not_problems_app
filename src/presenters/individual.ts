import { notFound, redirect } from 'next/navigation';
import { getCurrentUser } from '@/server/auth';
import {
  obtenerMesActual,
} from '@/server-actions/queries';
import {
  obtenerResumenIndividual,
  obtenerHistoricoIndividual,
  derivarResumenIndividual,
} from '@/server-actions/individual-queries';
import {
  aportacionRepository,
  deudaIndividualRepository,
  gastoIndividualRepository,
  mesRepository,
  pagoPrevistoIndividualRepository,
  presupuestoIndividualRepository,
} from '@/server-actions/repositories';
import { mapearDeudasVista } from '@/vistas/deudas';
import { mapearPagosPrevistosMes, mapearGestionPagosPrevistos } from '@/vistas/pagos-previstos';
import { cifrasDeResumenIndividual } from '@/vistas/cifras-mes';
import { derivarDetalleMesVista } from '@/vistas/detalle-mes';
import { fechaPrevista } from '@/domain/rules/PagosPrevistosAnuales';
import { ventanaDeMes } from '@/domain/rules/VentanaEdicionGastos';
import { formatShortDate, nombreMes } from '@/lib/formatters/date';
import { formatCurrency } from '@/lib/formatters/currency';
import {
  rutaGastos,
  rutaGastosNuevoEnMes,
  rutaHistorico,
  rutaHistoricoDetalle,
} from '@/lib/cuenta';
import {
  aportar,
  gastos as gastosLiterales,
  gastosErrores,
  historico as literalesHistorico,
  historicoDetalle,
  inicio,
  resumen as literalesResumen,
} from '@/literals';
import type { ContextoCuenta } from './contrato';
import { avisoCongeladoDe, fechasAltaEnMes } from './auxiliares';
import type { InicioResumenVista } from '@/vistas/inicio';
import type { DetalleMesVista } from '@/vistas/detalle-mes';
import type {
  DatosUltimosGastos,
  VistaPantallaAportar,
  VistaPantallaFormGasto,
  VistaGestionDeudas,
  VistaGestionPagosPrevistos,
  VistaPantallaGastos,
  VistaPantallaHistorico,
} from '@/vistas/pantallas';

/**
 * Dueño de TODOS los datos de este adaptador: el usuario de la sesión
 * (owner-first, D8/IA-1). Ningún método individual consulta datos de otra
 * persona: los repositorios filtran en SQL a partir de este id.
 */
async function usuarioDeSesion() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');
  return user;
}

/**
 * ADAPTADOR del área INDIVIDUAL: mismas vistas que la cuenta conjunta (mismo
 * contrato), pero con los datos del usuario de la sesión. La estructura y el
 * lenguaje son neutros en las dos áreas; los rótulos solo se separan cuando la
 * cifra significa algo distinto (la cuota propia no es lo aportado a lo común).
 */
export const adaptadorIndividual: ContextoCuenta = {
  variante: 'individual',

  /* ---------------------------------------------------------------------- */
  /* Inicio                                                                  */
  /* ---------------------------------------------------------------------- */

  async resumenInicio(): Promise<InicioResumenVista | null> {
    const user = await usuarioDeSesion();
    const resumen = await obtenerResumenIndividual(user.id);
    const hayMes = resumen.mesId !== '';

    // Mismo TIPO de información que la cuenta conjunta: el anillo, la cifra que
    // lleva debajo y el aviso giran siempre en torno al PRESUPUESTO del mes, no a
    // la cuota. Cada cuenta enseña sus propios números (el presupuesto propio
    // aquí, el compartido en la conjunta), pero lo que se informa es lo mismo.
    // Antes, sin presupuesto propio, la individual saltaba a la cuota y rompía la
    // paridad.
    const sobrePresupuesto =
      resumen.restantePresupuesto != null && resumen.restantePresupuesto < 0;
    const hayPresupuesto = resumen.presupuesto != null;

    // Sin presupuesto (aún sin fijar) el anillo mide lo gastado sobre la cuota,
    // igual que en la conjunta mide `gastado / aportado`: si un gasto no bajara
    // la barra en una de las dos cuentas, la paridad se rompería en la cifra que
    // el usuario usa para decidir.
    const porcentajeSobreCuota =
      resumen.cuota != null && resumen.cuota > 0
        ? Math.round((resumen.gastado / resumen.cuota) * 100)
        : 0;

    return {
      titulo: hayMes
        ? `${nombreMes(resumen.mes)} ${resumen.anio}`
        : inicio.sinMesAbierto,
      hayDatos: hayMes,
      mensajeSinDatos: inicio.sinDatos,
      anillo: {
        porcentaje: hayPresupuesto
          ? (resumen.porcentajePresupuesto ?? 0)
          : porcentajeSobreCuota,
        etiqueta: hayPresupuesto
          ? literalesResumen.presupuestoRing
          : literalesResumen.gastadoRing,
      },
      cifraAnillo: {
        etiqueta: literalesResumen.presupuesto,
        valor: resumen.presupuesto,
      },
      tarjetas: [
        {
          variante: 'aportado',
          // La cuota (sueldo x porcentaje propio), no el bruto: es el mismo
          // número que mide el anillo del que salen `gastado` y `disponible`.
          // Se rotula "Aportado" para mantener coherencia con la cuenta
          // conjunta: en ambas áreas es la cifra de entrada de dinero del mes.
          etiqueta: literalesResumen.aportado,
          importe: resumen.cuota,
        },
        {
          variante: 'gastado',
          etiqueta: literalesResumen.gastado,
          importe: resumen.gastado,
        },
        {
          variante: 'ahorro',
          etiqueta: literalesResumen.ahorro,
          importe: resumen.ahorro,
        },
      ],
      avisoSuperado: sobrePresupuesto
        ? inicio.teHasPasadoPresupuesto(
            formatCurrency(-(resumen.restantePresupuesto as number)),
          )
        : undefined,
      // El contador "· N gastos" también es paridad: la conjunta lo muestra bajo la
      // cifra del anillo y el área individual no lo tenía.
      notaCifraAnillo: hayMes
        ? `· ${inicio.contadorGastos(resumen.numeroGastos)}`
        : undefined,
    };
  },

  async ultimosGastosInicio(): Promise<DatosUltimosGastos> {
    const user = await usuarioDeSesion();
    const mes = await obtenerMesActual();

    // Sin mes abierto no hay nada que listar: se mantiene el resumen como única
    // sección visible, en vez de añadir un bloque vacío sin explicación.
    if (!mes) return null;

    // Owner-first: la consulta solo puede devolver gastos de la sesión (D8).
    const gastos = await gastoIndividualRepository.findByMes(user.id, mes.id);

    return {
      variante: 'individual',
      // Sin `creador`: los gastos son del propio usuario y el pie de fila no
      // necesita repetir el nombre en cada línea.
      gastos: gastos.map((g) => ({
        id: g.id,
        detalle: g.detalle,
        categoria: g.categoria,
        importe: g.importe,
      })),
    };
  },

  /* ---------------------------------------------------------------------- */
  /* Gastos                                                                  */
  /* ---------------------------------------------------------------------- */

  async vistaGastos(): Promise<VistaPantallaGastos> {
    const user = await usuarioDeSesion();

    const [mes, deudas] = await Promise.all([
      obtenerMesActual(),
      deudaIndividualRepository.findAll(user.id),
    ]);

    const gastos = mes
      ? await gastoIndividualRepository.findByMes(user.id, mes.id)
      : [];

    const pagosPrevistos = await pagoPrevistoIndividualRepository.findAll(user.id);

    if (!mes) {
      return {
        variante: 'individual',
        gastos: [],
        pagosPrevistosMes: [],
        deudas: mapearDeudasVista(deudas),
        sinMes: inicio.sinMesAbierto,
      };
    }

    return {
      variante: 'individual',
      gastos,
      pagosPrevistosMes: mapearPagosPrevistosMes(
        pagosPrevistos,
        mes,
        new Date(),
      ),
      deudas: mapearDeudasVista(deudas),
      sinMes: null,
    };
  },

  /* ---------------------------------------------------------------------- */
  /* Aportar                                                                 */
  /* ---------------------------------------------------------------------- */

  async vistaAportar(): Promise<VistaPantallaAportar> {
    const user = await usuarioDeSesion();

    const mes = await obtenerMesActual();
    if (!mes) {
      return {
        variante: 'individual',
        sinMes: aportar.sinMesAbierto,
        mes: null,
        usuarios: [],
        aportaciones: [],
        presupuestoIndividual: null,
      };
    }

    // `aportacion` y `presupuesto` se filtran al usuario de la sesión: la
    // privacidad la garantiza el `usuarioId` owner-first del repositorio, no el
    // componente. El array llega con 1 elemento, como en la conjunta llega con 2.
    const [aportacion, presupuesto] = await Promise.all([
      aportacionRepository.findByMesAndUsuario(mes.id, user.id),
      presupuestoIndividualRepository.findByMes(user.id, mes.id),
    ]);

    return {
      variante: 'individual',
      sinMes: null,
      mes,
      usuarios: [user],
      aportaciones: aportacion ? [aportacion] : [],
      presupuestoIndividual: presupuesto,
    };
  },

  /* ---------------------------------------------------------------------- */
  /* Alta y edición de gasto mensual                                         */
  /* ---------------------------------------------------------------------- */

  async vistaNuevoGasto(
    pagoPrevistoId?: string | null,
    mesDestinoId?: string | null,
  ): Promise<VistaPantallaFormGasto> {
    const user = await usuarioDeSesion();
    const desdeDetalle = Boolean(mesDestinoId);
    const mes = desdeDetalle
      ? await mesRepository.findById(mesDestinoId as string)
      : await obtenerMesActual();
    if (desdeDetalle && !mes) {
      notFound();
    }

    if (desdeDetalle && mes) {
      const ventana = ventanaDeMes(new Date(), mes.anio, mes.mes);
      if (!ventana.puedeCrear) {
        return {
          variante: 'individual',
          sinMes: gastosErrores.mesCongeladoNuevos,
          avisoCongelado: null,
          gasto: null,
          mesId: null,
          prefill: null,
          fechaInicial: null,
          fechaMin: null,
          fechaMax: null,
          hrefExito: rutaHistoricoDetalle('individual', mes.id),
        };
      }
    }

    let prefill: VistaPantallaFormGasto['prefill'] = null;
    if (pagoPrevistoId) {
      const previsto = await pagoPrevistoIndividualRepository.findById(user.id, pagoPrevistoId);
      if (previsto) {
        const anio = mes?.anio ?? new Date().getFullYear();
        prefill = {
          detalle: previsto.detalle,
          categoria: previsto.categoria,
          importe:
            previsto.importeReferencia != null
              ? (previsto.importeReferencia / 100).toString().replace('.', ',')
              : '',
          fechaGasto: fechaPrevista(previsto, anio),
          pagoPrevistoId: previsto.id,
        };
      }
    }

    const fechas = desdeDetalle && mes ? fechasAltaEnMes(mes.anio, mes.mes) : null;
    return {
      variante: 'individual',
      sinMes: mes ? null : inicio.sinMesAbierto,
      avisoCongelado: null,
      gasto: null,
      mesId: mes?.id ?? null,
      prefill,
      fechaInicial: fechas?.fechaInicial ?? null,
      fechaMin: fechas?.fechaMin ?? null,
      fechaMax: fechas?.fechaMax ?? null,
      hrefExito:
        desdeDetalle && mes
          ? rutaHistoricoDetalle('individual', mes.id)
          : rutaGastos('individual'),
    };
  },

  async vistaEditarGasto(gastoId: string): Promise<VistaPantallaFormGasto> {
    const user = await usuarioDeSesion();

    // La lectura es owner-first (`findById(usuarioId, id)`): si el id es de otra
    // persona la consulta devuelve `null` y la pantalla responde 404, sin
    // distinguir entre "no existe" y "no es tuyo" para no revelar la existencia
    // de datos ajenos.
    const gasto = await gastoIndividualRepository.findById(user.id, gastoId);
    if (!gasto) {
      notFound();
    }

    return {
      variante: 'individual',
      sinMes: null,
      avisoCongelado: avisoCongeladoDe(gasto.fechaGasto),
      gasto,
      mesId: null,
      prefill: null,
      fechaInicial: null,
      fechaMin: null,
      fechaMax: null,
      hrefExito: rutaGastos('individual'),
    };
  },

  /* ---------------------------------------------------------------------- */
  /* Histórico y detalle de mes                                              */
  /* ---------------------------------------------------------------------- */

  async vistaHistorico(): Promise<VistaPantallaHistorico> {
    const user = await usuarioDeSesion();

    const historico = await obtenerHistoricoIndividual(user.id);

    return {
      vacio: historico.length === 0,
      sinMeses: literalesHistorico.sinMeses,
      tarjetas: historico.map((h) => ({
        mesId: h.mes.id,
        anio: h.mes.anio,
        mes: h.mes.mes,
        href: rutaHistoricoDetalle('individual', h.mes.id),
        estado: h.permisos.estado,
        esDeficit: h.resumen.ahorro != null && h.resumen.ahorro < 0,
        columnas: [
          // El importe aportado (cuota propia en la individual). Va en la
          // misma columna que "Aportado" en la conjunta y con el mismo rótulo
          // para que las dos áreas sean coherentes verticalmente.
          {
            etiqueta: literalesResumen.aportado,
            valor: h.resumen.cuota,
            variante: 'aportado',
          },
          {
            etiqueta: literalesResumen.gastado,
            valor: h.resumen.gastado,
            variante: 'gastado',
          },
          {
            // PARIDAD: el presupuesto es una de las cuatro columnas del resumen
            // conjunto y aquí es un tope por persona. Que la tarjeta sea la misma
            // no basta para que la cifra esté: tiene que entrar en el modelo.
            etiqueta: literalesResumen.presupuesto,
            valor: h.resumen.presupuesto,
            variante: 'neutro',
          },
          {
            // Mismo criterio que la cuenta conjunta: un saldo negativo se rotula
            // "Déficit", no "Disponible". Pintar en coral una cifra llamada
            // "Disponible" se contradecía a sí misma.
            etiqueta:
              h.resumen.ahorro != null && h.resumen.ahorro < 0
                ? literalesResumen.deficit
                : literalesResumen.ahorro,
            valor: h.resumen.ahorro,
            variante: 'saldo',
          },
        ],
      })),
    };
  },

  async vistaDetalleMes(mesId: string): Promise<DetalleMesVista> {
    const user = await usuarioDeSesion();

    const mes = await mesRepository.findById(mesId);
    if (!mes) {
      notFound();
    }

    const [aportacion, gastos, presupuesto] = await Promise.all([
      aportacionRepository.findByMesAndUsuario(mes.id, user.id),
      gastoIndividualRepository.findByMes(user.id, mes.id),
      presupuestoIndividualRepository.findByMes(user.id, mes.id),
    ]);

    const permisos = ventanaDeMes(new Date(), mes.anio, mes.mes);
    const resumenMes = derivarResumenIndividual(
      mes,
      aportacion,
      gastos,
      presupuesto?.presupuesto ?? null,
    );

    return derivarDetalleMesVista({
      cifras: cifrasDeResumenIndividual(resumenMes),
      rotulos: {
        aportacion: literalesResumen.aportado,
        gastado: literalesResumen.gastado,
        presupuesto: literalesResumen.presupuesto,
        saldo: literalesResumen.ahorro,
        deficit: literalesResumen.deficit,
      },
      hrefVolver: rutaHistorico('individual'),
      titulo: `${nombreMes(mes.mes)} ${mes.anio}`,
      gastos,
      formatearFecha: formatShortDate,
      sinGastos: historicoDetalle.sinGastos,
      recurrente: gastosLiterales.recurrente,
      variante: 'individual',
      puedeEditar: permisos.puedeEditar,
      puedeEliminar: permisos.puedeEliminar,
      hrefAnadirGasto: permisos.puedeCrear
        ? rutaGastosNuevoEnMes('individual', mes.id)
        : null,
    });
  },

  async vistaGestionPagosPrevistos(): Promise<VistaGestionPagosPrevistos> {
    const user = await usuarioDeSesion();
    const pagos = await pagoPrevistoIndividualRepository.findAll(user.id);
    return {
      variante: 'individual',
      pagos: mapearGestionPagosPrevistos(pagos, new Date()),
    };
  },

  async vistaGestionDeudas(): Promise<VistaGestionDeudas> {
    const user = await usuarioDeSesion();
    const deudas = await deudaIndividualRepository.findAll(user.id);
    return {
      variante: 'individual',
      deudas: mapearDeudasVista(deudas),
    };
  },
};
