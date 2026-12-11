import {
  AportacionDrizzleRepository,
  DeudaDrizzleRepository,
  DeudaIndividualDrizzleRepository,
  GastoDrizzleRepository,
  GastoIndividualDrizzleRepository,
  HistoricoDrizzleRepository,
  MesDrizzleRepository,
  PagoPrevistoDrizzleRepository,
  PagoPrevistoIndividualDrizzleRepository,
  PresupuestoIndividualDrizzleRepository,
  UsuarioDrizzleRepository,
  AuthIntentosDrizzleRepository,
} from '.';

/**
 * Composición de raíz (Dependency Injection container): instancias singleton de
 * los repositorios para toda la aplicación. Vive en infraestructura para que
 * ninguna capa superior (server-actions, server/auth) dependa de otra a la hora
 * de construirlos (DIP). La conexión se abre lazy con el primer uso (getDb()).
 */
export const mesRepository = new MesDrizzleRepository();
export const aportacionRepository = new AportacionDrizzleRepository();
export const gastoRepository = new GastoDrizzleRepository();
export const gastoIndividualRepository = new GastoIndividualDrizzleRepository();
export const deudaRepository = new DeudaDrizzleRepository();
export const deudaIndividualRepository = new DeudaIndividualDrizzleRepository();
export const historicoRepository = new HistoricoDrizzleRepository();
export const usuarioRepository = new UsuarioDrizzleRepository();
export const pagoPrevistoRepository = new PagoPrevistoDrizzleRepository();
export const pagoPrevistoIndividualRepository = new PagoPrevistoIndividualDrizzleRepository();
export const presupuestoIndividualRepository = new PresupuestoIndividualDrizzleRepository();
export const authIntentosRepository = new AuthIntentosDrizzleRepository();