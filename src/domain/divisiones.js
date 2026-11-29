import { generarId } from '../util/id.js';
import { hoyISO } from '../util/fechas.js';
import { saldoCuenta, afectaAlSaldo } from './cuentas.js';
import { crearTraspaso } from './traspasos.js';

export function crearDivision(state, { cuentaId, nombre, objetivo, objetivoFecha, color }) {
  const orden = divisionesDeCuenta(state, cuentaId).length + 1;
  const division = {
    id: generarId('div'),
    cuentaId,
    nombre,
    objetivo: objetivo ? Math.round(Number(objetivo) * 100) / 100 : null,
    objetivoFecha: objetivoFecha || null,
    color: color || '#199e70',
    orden,
  };
  state.divisiones.push(division);
  return division;
}

export function editarDivision(state, id, cambios) {
  const division = state.divisiones.find((d) => d.id === id);
  if (division) Object.assign(division, cambios);
}

export function eliminarDivision(state, id) {
  state.movimientos.forEach((m) => {
    if (m.divisionId === id) m.divisionId = null;
  });
  state.traspasos.forEach((t) => {
    if (t.divisionOrigen === id) t.divisionOrigen = null;
    if (t.divisionDestino === id) t.divisionDestino = null;
  });
  state.divisiones = state.divisiones.filter((d) => d.id !== id);
}

export function divisionesDeCuenta(state, cuentaId) {
  return state.divisiones.filter((d) => d.cuentaId === cuentaId).sort((a, b) => a.orden - b.orden);
}

export function saldoDivision(state, divisionId) {
  if (!divisionId) return 0;
  const division = state.divisiones.find((d) => d.id === divisionId);
  const cuenta = state.cuentas.find((c) => c.id === division?.cuentaId);
  let saldo = 0;
  for (const m of state.movimientos) {
    if (m.divisionId !== divisionId || !afectaAlSaldo(cuenta, m.fecha)) continue;
    saldo += m.tipo === 'ingreso' ? m.importe : -m.importe;
  }
  for (const t of state.traspasos) {
    if (!afectaAlSaldo(cuenta, t.fecha)) continue;
    if (t.divisionDestino === divisionId) saldo += t.importe;
    if (t.divisionOrigen === divisionId) saldo -= t.importe;
  }
  return Math.round(saldo * 100) / 100;
}

export function sinAsignar(state, cuentaId) {
  const saldo = saldoCuenta(state, cuentaId);
  const sumaDivisiones = divisionesDeCuenta(state, cuentaId).reduce((t, d) => t + saldoDivision(state, d.id), 0);
  return Math.round((saldo - sumaDivisiones) * 100) / 100;
}

// Mueve `importe` entre el "Sin asignar" de la cuenta y una división: positivo asigna dinero a
// la división; negativo lo devuelve de la división al "Sin asignar" (p. ej. para cubrir un
// "Sin asignar" en números rojos tras un ajuste).
function moverConSinAsignar(state, cuentaId, divisionId, importe, fecha, nota) {
  const cantidad = Math.round(Math.abs(importe) * 100) / 100;
  if (cantidad <= 0) return null;
  const haciaDivision = importe > 0;
  return crearTraspaso(state, {
    fecha: fecha || hoyISO(),
    importe: cantidad,
    cuentaOrigen: cuentaId,
    divisionOrigen: haciaDivision ? null : divisionId,
    cuentaDestino: cuentaId,
    divisionDestino: haciaDivision ? divisionId : null,
    nota,
  });
}

const formatoEuros = (n) => `${n.toLocaleString('es-ES', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' })} €`;

function comprobarSaldoDivisiones(state, reparto) {
  reparto.forEach((r) => {
    if (!(r.importe < 0)) return;
    const saldo = saldoDivision(state, r.divisionId);
    if (-r.importe > saldo + 0.001) {
      const nombre = state.divisiones.find((d) => d.id === r.divisionId)?.nombre || 'la división';
      throw new Error(`No puedes quitar ${formatoEuros(-r.importe)} de "${nombre}": solo tiene ${formatoEuros(saldo)}.`);
    }
  });
}

// reparto: [{ divisionId, porcentaje }] sobre el "Sin asignar" actual de la cuenta. Si el
// "Sin asignar" es negativo, cada porcentaje indica qué parte del descubierto cubre esa división.
export function repartirPorPorcentaje(state, cuentaId, reparto, fecha) {
  const totalPct = reparto.reduce((t, r) => t + Number(r.porcentaje), 0);
  if (totalPct > 100.001) throw new Error('El reparto supera el 100%');
  const disponible = sinAsignar(state, cuentaId);
  const importes = reparto
    .filter((r) => r.porcentaje > 0)
    .map((r) => ({ divisionId: r.divisionId, importe: Math.round(disponible * (r.porcentaje / 100) * 100) / 100 }));
  comprobarSaldoDivisiones(state, importes);
  return importes
    .map((r) => moverConSinAsignar(state, cuentaId, r.divisionId, r.importe, fecha, 'Reparto por porcentaje'))
    .filter(Boolean);
}

// reparto: [{ divisionId, importe }] importes fijos en €. Positivo: del "Sin asignar" a la
// división. Negativo: de la división al "Sin asignar". El total neto no puede superar lo
// que hay sin asignar (si está en negativo, hay que quitar al menos ese importe).
export function repartirPorImporte(state, cuentaId, reparto, fecha) {
  const disponible = sinAsignar(state, cuentaId);
  const limpio = reparto.map((r) => ({ divisionId: r.divisionId, importe: Math.round(Number(r.importe || 0) * 100) / 100 }));
  const totalImporte = limpio.reduce((t, r) => t + r.importe, 0);
  if (totalImporte > Math.max(0, disponible) + 0.001 && totalImporte > 0) throw new Error('El reparto supera el importe sin asignar');
  comprobarSaldoDivisiones(state, limpio);
  return limpio
    .map((r) => moverConSinAsignar(state, cuentaId, r.divisionId, r.importe, fecha, 'Reparto por importe'))
    .filter(Boolean);
}

// Cuánto falta ahorrar al mes para llegar al objetivo en objetivoFecha
export function ahorroMensualNecesario(state, divisionId) {
  const division = state.divisiones.find((d) => d.id === divisionId);
  if (!division || !division.objetivo || !division.objetivoFecha) return null;
  const saldo = saldoDivision(state, divisionId);
  const restante = division.objetivo - saldo;
  if (restante <= 0) return 0;
  const hoy = new Date();
  const meta = new Date(`${division.objetivoFecha}T00:00:00`);
  const mesesRestantes = Math.max(1, (meta.getFullYear() - hoy.getFullYear()) * 12 + (meta.getMonth() - hoy.getMonth()));
  return Math.round((restante / mesesRestantes) * 100) / 100;
}
