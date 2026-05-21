'use strict';

/* ─── Constantes del negocio ──────────────────────── */
const MAX_ESPECIAL_DIA   = 50;
const MAX_TAZAS_PERSONA  = 2;
const MAX_CATA_CUPOS     = 8;

const PRECIOS = { v60: 5, kyoto: 7, siphon: 8, cata: 25 };

const NOMBRES_METODO = {
  v60:    'V60',
  kyoto:  'Kyoto Drip',
  siphon: 'Siphon',
  cata:   'Cata Semanal'
};

const STORAGE_KEY = 'ookini_v1';

/* ─── Helpers de seguridad ───────────────────────── */
// OWASP A03: sanitización de texto — nunca se inserta con innerHTML
function sanitize(str, maxLen = 300) {
  if (typeof str !== 'string') return '';
  return str.trim().slice(0, maxLen);
}

// OWASP A03: validación de email robusta (RFC-like)
function emailValido(email) {
  if (typeof email !== 'string' || email.length > 254) return false;
  return /^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z]{2,})+$/.test(email);
}

function nombreValido(nombre) {
  const n = nombre.trim();
  return n.length >= 2 && n.length <= 100 && /^[\p{L}\p{M}\s'.,-]+$/u.test(n);
}

function fechaFutura(dateStr) {
  if (!dateStr) return false;
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const sel = new Date(dateStr + 'T12:00:00');
  return sel > hoy;
}

function esSabado(dateStr) {
  return new Date(dateStr + 'T12:00:00').getDay() === 6;
}

function generarId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 9);
}

/* ─── Almacenamiento local ───────────────────────── */
function leerStorage() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { especial: {}, cata: {} };
    const d = JSON.parse(raw);
    return {
      especial: (d && typeof d.especial === 'object') ? d.especial : {},
      cata:     (d && typeof d.cata     === 'object') ? d.cata     : {}
    };
  } catch { return { especial: {}, cata: {} }; }
}

function guardarStorage(data) {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(data)); }
  catch (e) { console.warn('localStorage no disponible:', e); }
}

/* ─── Consultas de disponibilidad ────────────────── */
function tazasEspecialesDelDia(fecha) {
  const d = leerStorage();
  return (d.especial[fecha] || { total: 0 }).total || 0;
}

function tazasPersonaDelDia(fecha, email) {
  const d = leerStorage();
  const dia = d.especial[fecha] || { reservas: [] };
  return (dia.reservas || [])
    .filter(r => r.email === email.toLowerCase())
    .reduce((s, r) => s + r.tazas, 0);
}

function cuposOcupadosCata(fecha) {
  const d = leerStorage();
  return (d.cata[fecha] || { cupos: 0 }).cupos || 0;
}

/* ─── Próximos sábados ────────────────────────────── */
function proximosSabados(n = 4) {
  const sabados = [];
  const hoy = new Date(); hoy.setHours(0,0,0,0);
  const d = new Date(hoy);
  d.setDate(d.getDate() + 1);
  while (sabados.length < n) {
    if (d.getDay() === 6) sabados.push(d.toISOString().split('T')[0]);
    d.setDate(d.getDate() + 1);
  }
  return sabados;
}

/* ─── Referencias DOM ─────────────────────────────── */
const tipoSel     = document.getElementById('tipo');
const metodoSel   = document.getElementById('metodo');
const fechaInput  = document.getElementById('fecha');
const cantidadSel = document.getElementById('cantidad');
const nombreInput = document.getElementById('nombre');
const emailInput  = document.getElementById('email');
const submitBtn   = document.getElementById('submitBtn');
const formScreen  = document.getElementById('formScreen');
const confirmScr  = document.getElementById('confirmScreen');
const infoCard    = document.getElementById('infoCard');
const fechaHint   = document.getElementById('fecha-hint');
const formNote    = document.getElementById('form-note');

const metodoGroup   = document.getElementById('metodo-group');
const fechaGroup    = document.getElementById('fecha-group');
const cantidadGroup = document.getElementById('cantidad-group');
const datosGroup    = document.getElementById('datos-group');

/* ─── Límites de fecha ────────────────────────────── */
const max30   = new Date(); max30.setDate(max30.getDate() + 30);
const max30str = max30.toISOString().split('T')[0];

fechaInput.min = (() => {
  const m = new Date(); m.setDate(m.getDate() + 1);
  return m.toISOString().split('T')[0];
})();
fechaInput.max = max30str;

/* ─── Helpers de errores ──────────────────────────── */
function setError(fieldId, errId, msg) {
  const f = document.getElementById(fieldId);
  const e = document.getElementById(errId);
  if (f) f.classList.add('has-error');
  if (e) { e.textContent = msg; e.classList.add('show'); }
}

function clearError(fieldId, errId) {
  const f = document.getElementById(fieldId);
  const e = document.getElementById(errId);
  if (f) f.classList.remove('has-error');
  if (e) e.classList.remove('show');
}

function clearAllErrors() {
  document.querySelectorAll('.form-error-msg').forEach(el => el.classList.remove('show'));
  document.querySelectorAll('.has-error').forEach(el => el.classList.remove('has-error'));
}

/* ─── Actualizar tarjeta de info ──────────────────── */
function actualizarInfoCard() {
  const tipo   = tipoSel.value;
  const metodo = metodoSel.value;

  const icTitle = document.getElementById('ic-title');
  const icPrice = document.getElementById('ic-price');
  const icLbl   = document.getElementById('ic-limit-label');
  const icVal   = document.getElementById('ic-limit-val');

  if (tipo === 'especial' && metodo) {
    infoCard.classList.add('show');
    icTitle.textContent = NOMBRES_METODO[metodo] || '';
    icPrice.textContent = '$' + (PRECIOS[metodo] || '—') + ' por taza';
    icLbl.textContent   = 'Límite por persona / día';
    icVal.textContent   = 'Máx. 2 tazas';
  } else if (tipo === 'cata') {
    infoCard.classList.add('show');
    icTitle.textContent = 'Cata Semanal';
    icPrice.textContent = '$25 por persona · Incluye varias degustaciones';
    icLbl.textContent   = 'Cupos por sesión';
    icVal.textContent   = 'Máx. 8 personas';
  } else {
    infoCard.classList.remove('show');
  }
}

/* ─── Actualizar opciones de cantidad ─────────────── */
function actualizarCantidad(tipo, maxDisponible) {
  const lbl = document.getElementById('cantidad-label');
  cantidadSel.innerHTML = '';
  const max = (maxDisponible !== undefined)
    ? Math.min(tipo === 'especial' ? MAX_TAZAS_PERSONA : MAX_CATA_CUPOS, maxDisponible)
    : (tipo === 'especial' ? MAX_TAZAS_PERSONA : MAX_CATA_CUPOS);

  lbl.textContent = tipo === 'cata' ? 'Número de cupos' : 'Número de tazas';

  for (let i = 1; i <= Math.max(max, 1); i++) {
    const opt = document.createElement('option');
    opt.value = i;
    opt.textContent = i + (max <= 0 ? ' (sin disponibilidad)' : '');
    cantidadSel.appendChild(opt);
  }
}

/* ─── Mostrar / ocultar grupos por tipo ───────────── */
tipoSel.addEventListener('change', () => {
  clearAllErrors();
  const tipo = tipoSel.value;

  if (tipo === 'especial') {
    metodoGroup.style.display   = 'block';
    fechaGroup.style.display    = 'block';
    cantidadGroup.style.display = 'block';
    datosGroup.style.display    = 'block';
    formNote.classList.add('show');
    fechaInput.min = (() => { const m = new Date(); m.setDate(m.getDate()+1); return m.toISOString().split('T')[0]; })();
    fechaInput.max = max30str;
    fechaInput.value = '';
    fechaHint.textContent = '';
    actualizarCantidad('especial');
    metodoSel.value = '';
  } else if (tipo === 'cata') {
    metodoGroup.style.display   = 'none';
    metodoSel.value = '';
    fechaGroup.style.display    = 'block';
    cantidadGroup.style.display = 'block';
    datosGroup.style.display    = 'block';
    formNote.classList.add('show');
    const sabs = proximosSabados(4);
    fechaInput.min   = sabs[0];
    fechaInput.max   = sabs[sabs.length - 1];
    fechaInput.value = '';
    fechaHint.textContent = 'Las catas son los sábados. Próximas fechas: ' + sabs.slice(0,2).join(' · ');
    actualizarCantidad('cata');
  } else {
    metodoGroup.style.display   = 'none';
    fechaGroup.style.display    = 'none';
    cantidadGroup.style.display = 'none';
    datosGroup.style.display    = 'none';
    formNote.classList.remove('show');
    fechaHint.textContent = '';
  }

  actualizarInfoCard();
  revisarFormulario();
});

metodoSel.addEventListener('change', () => {
  actualizarInfoCard();
  revisarFormulario();
});

fechaInput.addEventListener('change', () => {
  const tipo  = tipoSel.value;
  const fecha = fechaInput.value;

  clearError('fecha', 'fecha-err');

  if (tipo === 'cata' && fecha) {
    if (!esSabado(fecha)) {
      setError('fecha', 'fecha-err', 'Las catas son los sábados. Por favor elige un sábado.');
    } else {
      const disponibles = MAX_CATA_CUPOS - cuposOcupadosCata(fecha);
      actualizarCantidad('cata', disponibles);
      if (disponibles <= 0) {
        setError('fecha', 'fecha-err', 'No hay cupos disponibles para esa fecha. Elige otra.');
      } else {
        fechaHint.textContent = disponibles + ' cupo(s) disponibles para esa cata.';
      }
    }
  }

  revisarFormulario();
});

cantidadSel.addEventListener('change', revisarFormulario);
nombreInput.addEventListener('input',  revisarFormulario);
emailInput.addEventListener('input',   revisarFormulario);

/* ─── Validación continua (habilita o deshabilita submit) ── */
function revisarFormulario() {
  const tipo   = tipoSel.value;
  const metodo = metodoSel.value;
  const fecha  = fechaInput.value;
  const cant   = parseInt(cantidadSel.value, 10);
  const nombre = nombreInput.value;
  const email  = emailInput.value;

  let ok = true;

  if (!tipo) ok = false;
  if (tipo === 'especial' && !['v60','kyoto','siphon'].includes(metodo)) ok = false;
  if (!fecha || !fechaFutura(fecha)) ok = false;
  if (tipo === 'cata' && fecha && !esSabado(fecha)) ok = false;
  if (!cant || cant < 1) ok = false;
  if (!nombreValido(nombre)) ok = false;
  if (!emailValido(email)) ok = false;

  submitBtn.disabled = !ok;
}

/* ─── Envío del formulario ────────────────────────── */
document.getElementById('reservaForm').addEventListener('submit', e => {
  e.preventDefault();
  clearAllErrors();

  /* OWASP A03: sanitizar y validar todas las entradas antes de usar */
  const tipo   = tipoSel.value;
  const metodo = metodoSel.value;
  const fecha  = sanitize(fechaInput.value, 10);
  const cant   = parseInt(cantidadSel.value, 10);
  const nombre = sanitize(nombreInput.value, 100);
  const email  = sanitize(emailInput.value, 254).toLowerCase();

  let errores = 0;

  if (!['especial','cata'].includes(tipo)) {
    setError('tipo', 'tipo-err', 'Selecciona un tipo de experiencia.');
    errores++;
  }

  if (tipo === 'especial' && !['v60','kyoto','siphon'].includes(metodo)) {
    setError('metodo', 'metodo-err', 'Selecciona un método válido.');
    errores++;
  }

  if (!fecha || !fechaFutura(fecha)) {
    setError('fecha', 'fecha-err', 'Elige una fecha futura válida.');
    errores++;
  } else if (tipo === 'cata' && !esSabado(fecha)) {
    setError('fecha', 'fecha-err', 'Las catas son los sábados. Elige un sábado.');
    errores++;
  }

  if (isNaN(cant) || cant < 1) {
    setError('cantidad', 'cantidad-err', 'Cantidad no válida.');
    errores++;
  }

  if (!nombreValido(nombre)) {
    setError('nombre', 'nombre-err', 'Ingresa un nombre válido (mínimo 2 letras).');
    errores++;
  }

  if (!emailValido(email)) {
    setError('email', 'email-err', 'Ingresa un correo electrónico válido.');
    errores++;
  }

  if (errores > 0) return;

  /* Verificar límites de negocio */
  if (tipo === 'especial') {
    const yaPersona = tazasPersonaDelDia(fecha, email);
    if (yaPersona + cant > MAX_TAZAS_PERSONA) {
      const restante = MAX_TAZAS_PERSONA - yaPersona;
      setError('cantidad', 'cantidad-err',
        restante <= 0
          ? 'Ya tienes el máximo de 2 tazas reservadas para ese día con este correo.'
          : `Solo puedes reservar ${restante} taza(s) más ese día (máx. 2 por persona).`
      );
      return;
    }

    const totalDia = tazasEspecialesDelDia(fecha);
    if (totalDia + cant > MAX_ESPECIAL_DIA) {
      const restante = MAX_ESPECIAL_DIA - totalDia;
      setError('fecha', 'fecha-err',
        restante <= 0
          ? 'No hay disponibilidad de métodos especiales para ese día. Elige otra fecha.'
          : `Solo quedan ${restante} taza(s) disponibles para métodos especiales ese día.`
      );
      return;
    }
  }

  if (tipo === 'cata') {
    const ocupados = cuposOcupadosCata(fecha);
    if (ocupados + cant > MAX_CATA_CUPOS) {
      const restante = MAX_CATA_CUPOS - ocupados;
      setError('cantidad', 'cantidad-err',
        restante <= 0
          ? 'No hay cupos para esa cata. Elige otra fecha.'
          : `Solo quedan ${restante} cupo(s) para esa cata.`
      );
      return;
    }
  }

  /* Guardar reserva */
  const storage = leerStorage();
  const id = generarId();
  const ts = new Date().toISOString();

  if (tipo === 'especial') {
    if (!storage.especial[fecha]) storage.especial[fecha] = { total: 0, reservas: [] };
    storage.especial[fecha].total += cant;
    storage.especial[fecha].reservas.push({ id, nombre, email, metodo, tazas: cant, ts });
  } else {
    if (!storage.cata[fecha]) storage.cata[fecha] = { cupos: 0, reservas: [] };
    storage.cata[fecha].cupos += cant;
    storage.cata[fecha].reservas.push({ id, nombre, email, cupos: cant, ts });
  }

  guardarStorage(storage);

  /* Mostrar confirmación */
  mostrarConfirmacion({ tipo, metodo, fecha, cant, nombre, email });
});

function mostrarConfirmacion({ tipo, metodo, fecha, cant, nombre, email }) {
  const precio = tipo === 'especial' ? PRECIOS[metodo] * cant : PRECIOS.cata * cant;
  const metNombre = tipo === 'cata' ? 'Cata Semanal' : (NOMBRES_METODO[metodo] || metodo);
  const cantLabel = tipo === 'cata' ? 'Cupos' : 'Tazas';

  const fechaDisplay = (() => {
    try {
      return new Date(fecha + 'T12:00:00')
        .toLocaleDateString('es', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' });
    } catch { return fecha; }
  })();

  /* OWASP A03: usar textContent, nunca innerHTML con datos de usuario */
  const summary = document.getElementById('confirmSummary');
  summary.innerHTML = '';

  const filas = [
    ['Nombre',           nombre],
    ['Correo',           email],
    ['Experiencia',      metNombre],
    [cantLabel,          cant],
    ['Fecha',            fechaDisplay],
    ['Total estimado',   '$' + precio],
  ];

  filas.forEach(([lbl, val]) => {
    const row = document.createElement('div');
    row.className = 'confirm-row';

    const lSpan = document.createElement('span');
    lSpan.className = 'cr-label';
    lSpan.textContent = lbl;   // textContent: seguro

    const vSpan = document.createElement('span');
    vSpan.className = 'cr-val';
    vSpan.textContent = val;   // textContent: seguro

    row.appendChild(lSpan);
    row.appendChild(vSpan);
    summary.appendChild(row);
  });

  formScreen.style.display = 'none';
  confirmScr.classList.add('show');
  confirmScr.scrollIntoView({ behavior: 'smooth', block: 'center' });
}

document.getElementById('btnOtra').addEventListener('click', () => {
  confirmScr.classList.remove('show');
  formScreen.style.display = 'block';

  document.getElementById('reservaForm').reset();
  clearAllErrors();

  [metodoGroup, fechaGroup, cantidadGroup, datosGroup].forEach(el => el.style.display = 'none');
  formNote.classList.remove('show');
  infoCard.classList.remove('show');
  fechaHint.textContent = '';
  submitBtn.disabled = true;

  tipoSel.focus();
});

/* ─── Navegación ──────────────────────────────────── */
const navbar    = document.getElementById('navbar');
const hamburger = document.getElementById('hamburger');
const navLinks  = document.getElementById('navLinks');

window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 50);
}, { passive: true });

hamburger.addEventListener('click', () => {
  const open = navLinks.classList.toggle('open');
  hamburger.classList.toggle('open', open);
  hamburger.setAttribute('aria-expanded', open);
  navbar.classList.toggle('menu-open', open);

  // Prevenir scroll del body cuando el menú está abierto
  document.body.style.overflow = open ? 'hidden' : '';
});

navLinks.querySelectorAll('a').forEach(a => {
  a.addEventListener('click', () => {
    navLinks.classList.remove('open');
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    navbar.classList.remove('menu-open');
    document.body.style.overflow = '';
  });
});

document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && navLinks.classList.contains('open')) {
    navLinks.classList.remove('open');
    hamburger.classList.remove('open');
    hamburger.setAttribute('aria-expanded', 'false');
    navbar.classList.remove('menu-open');
    document.body.style.overflow = '';
    hamburger.focus();
  }
});

/* ─── Intersection Observer (animaciones fade-in) ──── */
const observer = new IntersectionObserver(entries => {
  entries.forEach(entry => {
    if (entry.isIntersecting) {
      entry.target.classList.add('visible');
      observer.unobserve(entry.target);
    }
  });
}, { threshold: 0.12 });

document.querySelectorAll('.fade-in').forEach(el => observer.observe(el));

/* ─── Año en el footer ─────────────────────────────── */
document.getElementById('year').textContent = new Date().getFullYear();
