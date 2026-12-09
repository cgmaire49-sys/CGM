let prfFilas = [];
let prfNoinsActual = "";
let prfNombreSalidaActual = "";
let prfNombreArchivoPersonalizado = false;
let prfNombreArchivoOrigen = "";
let prfIntervaloActual = 15;
let prfArchivoCargado = false;
let prfMarcaActiva = "landys_zmy";
let prfModoActual = "excel";
let prfFiltroEstado = "todos";
let prfFiltroFechaTexto = "";
let _prfAccionModal = null;
let _prfCancelarModalAccion = null;
let _prfIndiceCicloNoCero = 0;

const PRF_DESFASE_MINUTOS = -15;

const PRF_CONFIG_MEDIDORES = {
    landys_zmy: {
        label: "Landys ZMY",
        familia: "landys",
        canales: ["1", "2", "3", "4"],
        obisFecha: ["0-0:1.0.0"],
        canalesPatterns: [
            ["1-0:1.29.0", "1-1:1.29.0", "1-0:1.29.1", "1-1:1.29.1", ":1.29."],
            ["1-0:2.29.0", "1-1:2.29.0", "1-0:2.29.1", "1-1:2.29.1", ":2.29."],
            ["1-0:3.29.0", "1-1:3.29.0", "1-0:3.29.1", "1-1:3.29.1", ":3.29."],
            ["1-0:4.29.0", "1-1:4.29.0", "1-0:4.29.1", "1-1:4.29.1", ":4.29."]
        ]
    },
    landys_zmx: {
        label: "Landys ZMX",
        familia: "landys",
        canales: ["2", "3", "4", "5"],
        obisFecha: ["0-0:1.0.0"],
        canalesPatterns: [
            ["1-1:1.29.1", "1-0:1.29.1", "1-1:1.29.0", "1-0:1.29.0", ":1.29."],
            ["1-1:2.29.1", "1-0:2.29.1", "1-1:2.29.0", "1-0:2.29.0", ":2.29."],
            ["1-1:3.29.1", "1-0:3.29.1", "1-1:3.29.0", "1-0:3.29.0", ":3.29."],
            ["1-1:4.29.1", "1-0:4.29.1", "1-1:4.29.0", "1-0:4.29.0", ":4.29."]
        ]
    },
    metcom: {
        label: "METCOM",
        familia: "metcom",
        canales: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"],
        obisFecha: ["0-0:1.0.0", "reloj"],
        canalesPatterns: [
            [":1.29.0", ":1.29.1", ":1.29.", "(+a)"],
            [":2.29.0", ":2.29.1", ":2.29.", "(-a)"],
            [":3.29.0", ":3.29.1", ":3.29.", "(+r)"],
            [":4.29.0", ":4.29.1", ":4.29.", "(-r)"],
            [":32.25.0", ":32.25.", "tensión l1", "tension l1"],
            [":52.25.0", ":52.25.", "tensión l2", "tension l2"],
            [":72.25.0", ":72.25.", "tensión l3", "tension l3"],
            [":31.25.0", ":31.25.", "corriente l1"],
            [":51.25.0", ":51.25.", "corriente l2"],
            [":71.25.0", ":71.25.", "corriente l3"]
        ]
    }
};

function prfObtenerConfigActual() {
    const tipo = document.getElementById("prfTipoMedidor")?.value || "landys_zmy";
    return PRF_CONFIG_MEDIDORES[tipo] || PRF_CONFIG_MEDIDORES.landys_zmy;
}

window.addEventListener("DOMContentLoaded", () => {
    const sel = document.getElementById("prfTipoMedidor");
    if (sel) prfMarcaActiva = sel.value;
    prfInicializarDropZone();
    prfInicializarRangoCerosDefecto();
    prfActualizarVistaCorrerFecha();
    prfRenderizarCabeceraTabla();
    prfActualizarContadoresFiltro();
    prfConfigurarLimitesCalendario();
    prfRenderizarPreview();
});

window.addEventListener("beforeunload", (e) => {
    if (!prfArchivoCargado || prfFilas.length === 0) return;
    e.preventDefault();
    e.returnValue = "";
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const modal = document.getElementById("prfModalConfirmacion");
        if (modal && !modal.hidden) {
            prfCerrarModal();
        }
    }
});

function prfMostrarAviso(mensaje) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = mensaje;
    toast.classList.add("show");
    clearTimeout(window._prfToastTimer);
    window._prfToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 3000);
}

function prfHayTrabajoEnCursoExcel() {
    return Boolean(prfArchivoCargado || (Array.isArray(prfFilas) && prfFilas.length > 0));
}

function prfSolicitarCambioModo(nuevoModo) {
    const modoDestino = nuevoModo === "correr_fecha" ? "correr_fecha" : "excel";
    if (modoDestino === prfModoActual) return;

    if (prfModoActual === "excel" && modoDestino === "correr_fecha" && prfHayTrabajoEnCursoExcel()) {
        prfAbrirModal({
            badge: "Cambio de modo",
            titulo: "Cambiar a Cargar Ceros",
            mensaje: "Tienes un archivo o datos en curso en Excel nativo. Si cambias a Cargar Ceros, se perderá lo que estabas trabajando aquí. ¿Deseas continuar?",
            onAceptar: () => {
                prfLimpiarEstadoExcelSinConfirmar();
                prfCambiarModo("correr_fecha");
            },
            onCancelar: () => {
                prfCambiarModo("excel");
            }
        });
        return;
    }

    prfCambiarModo(modoDestino);
}

function prfLimpiarEstadoExcelSinConfirmar() {
    prfFilas = [];
    prfNoinsActual = "";
    prfNombreSalidaActual = "";
    prfNombreArchivoPersonalizado = false;
    prfNombreArchivoOrigen = "";
    prfArchivoCargado = false;
    prfFiltroEstado = "todos";
    prfFiltroFechaTexto = "";

    const inpFile = document.getElementById("prfInputArchivo");
    if (inpFile) inpFile.value = "";
    const inpNoins = document.getElementById("prfInputNoins");
    if (inpNoins) inpNoins.value = "";
    const inpNombre = document.getElementById("prfInputNombreArchivo");
    if (inpNombre) inpNombre.value = "";
    const inpFecha = document.getElementById("prfInputFechaFiltro");
    if (inpFecha) inpFecha.value = "";
    const badge = document.getElementById("prfEstadoBadge");
    if (badge) badge.textContent = "Sin archivo cargado";

    prfActualizarContadoresFiltro();
    prfConfigurarLimitesCalendario();
    prfRenderizarPreview();
}

function prfCambiarModo(modo) {
    prfModoActual = modo === "correr_fecha" ? "correr_fecha" : "excel";

    const tabExcel = document.getElementById("prfTabExcel");
    const tabCorrer = document.getElementById("prfTabCorrerFecha");
    const bloqueExcel = document.getElementById("prfBloqueExcel");
    const bloqueCorrer = document.getElementById("prfBloqueCorrerFecha");
    const panelCorrerTabla = document.getElementById("prfPanelCorrerTabla");
    const panelResumen = document.getElementById("prfPanelResumen");
    const panelPreview = document.getElementById("prfPanelPreviewExcel");

    if (tabExcel) tabExcel.classList.toggle("is-active", prfModoActual === "excel");
    if (tabCorrer) tabCorrer.classList.toggle("is-active", prfModoActual === "correr_fecha");

    if (bloqueExcel) bloqueExcel.hidden = prfModoActual !== "excel";
    if (bloqueCorrer) bloqueCorrer.hidden = prfModoActual !== "correr_fecha";

    if (panelCorrerTabla) panelCorrerTabla.hidden = prfModoActual !== "correr_fecha";
    if (panelPreview) panelPreview.hidden = prfModoActual !== "excel";
    if (panelResumen) {
        panelResumen.hidden = prfModoActual !== "excel" || !prfArchivoCargado;
    }

    if (prfModoActual === "correr_fecha") {
        prfInicializarRangoCerosDefecto();
        prfActualizarVistaCorrerFecha();
    }
}

function prfParsearDatetimeLocal(valorIso) {
    const m = String(valorIso ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return null;
    const f = new Date(
        Number(m[1]),
        Number(m[2]) - 1,
        Number(m[3]),
        Number(m[4]),
        Number(m[5]),
        0
    );
    return isNaN(f.getTime()) ? null : f;
}

function prfToDatetimeLocalStr(fecha) {
    const pad = n => String(n).padStart(2, "0");
    return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}T${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

function prfFormatearFechaHoraCeros(fecha) {
    const pad = n => String(n).padStart(2, "0");
    return `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
}

function prfInicializarRangoCerosDefecto() {
    const inpInicio = document.getElementById("prfCorrerFechaInicio");
    const inpFin = document.getElementById("prfCorrerFechaFin");
    const ahora = new Date();
    ahora.setSeconds(0, 0);

    if (inpInicio && !inpInicio.value) {
        const inicio = new Date(ahora.getTime() - 60 * 60 * 1000);
        inpInicio.value = prfToDatetimeLocalStr(inicio);
    }
    if (inpFin && !inpFin.value) {
        inpFin.value = prfToDatetimeLocalStr(ahora);
    }
}

function prfSanitizarCorrerNoins(valor) {
    const soloNumeros = String(valor ?? "").replace(/\D+/g, "");
    const input = document.getElementById("prfCorrerNoins");
    if (input && input.value !== soloNumeros) {
        input.value = soloNumeros;
    }
    prfActualizarVistaCorrerFecha();
}

function prfConstruirCsvCargarCeros() {
    const marcaKey = document.getElementById("prfCorrerMarca")?.value || "landys_zmx";
    const config = PRF_CONFIG_MEDIDORES[marcaKey] || PRF_CONFIG_MEDIDORES.landys_zmx;
    const noins = (document.getElementById("prfCorrerNoins")?.value || "").replace(/\D+/g, "").trim();

    let intervalo = parseInt(document.getElementById("prfCorrerIntervalo")?.value || "15", 10);
    if (!Number.isFinite(intervalo) || intervalo < 1) intervalo = 15;

    const fechaIni = prfParsearDatetimeLocal(document.getElementById("prfCorrerFechaInicio")?.value || "");
    const fechaFin = prfParsearDatetimeLocal(document.getElementById("prfCorrerFechaFin")?.value || "");

    const encabezadoCols = ["NOINS", "DATETIME", "NOINTERVALS", "FLAG", "NUM_LOG", ...config.canales];
    const ceros = config.canales.map(() => "0");
    const filasCols = [];

    if (fechaIni && fechaFin && fechaIni.getTime() <= fechaFin.getTime()) {
        const pasoMs = intervalo * 60 * 1000;
        const maxFilas = 10000;
        let actual = new Date(fechaIni.getTime());

        while (actual.getTime() <= fechaFin.getTime() && filasCols.length < maxFilas) {
            filasCols.push([
                noins,
                prfFormatearFechaHoraCeros(actual),
                String(intervalo),
                "0",
                "1",
                ...ceros
            ]);
            actual = new Date(actual.getTime() + pasoMs);
        }
    }

    const encabezado = encabezadoCols.join(";");
    const cuerpo = filasCols.map(f => f.join(";")).join("\r\n");
    const textoCsv = filasCols.length > 0 ? `${encabezado}\r\n${cuerpo}\r\n` : `${encabezado}\r\n`;

    return {
        noins,
        intervalo,
        fechaIni,
        fechaFin,
        encabezadoCols,
        filasCols,
        textoCsv
    };
}

function prfActualizarVistaCorrerFecha() {
    const trHead = document.getElementById("prfCabeceraCorrer");
    const tbody = document.getElementById("prfCuerpoCorrer");
    const pill = document.getElementById("prfContadorCeros");
    if (!trHead || !tbody) return;

    const { encabezadoCols, filasCols, fechaIni, fechaFin } = prfConstruirCsvCargarCeros();
    trHead.innerHTML = encabezadoCols.map(col => `<th>${prfEscaparHtml(col)}</th>`).join("");

    if (pill) {
        pill.textContent = `${filasCols.length} ${filasCols.length === 1 ? "fila" : "filas"}`;
    }

    if (!fechaIni || !fechaFin) {
        tbody.innerHTML = `<tr><td colspan="${encabezadoCols.length}" class="empty-msg">Selecciona fecha/hora de inicio y fin para generar los ceros.</td></tr>`;
        return;
    }

    if (fechaIni.getTime() > fechaFin.getTime()) {
        tbody.innerHTML = `<tr><td colspan="${encabezadoCols.length}" class="empty-msg">La fecha/hora de inicio no puede ser mayor que la fecha/hora de fin.</td></tr>`;
        return;
    }

    if (filasCols.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${encabezadoCols.length}" class="empty-msg">Sin intervalos en el rango seleccionado.</td></tr>`;
        return;
    }

    tbody.innerHTML = filasCols
        .map(filaCols => `<tr>${filaCols.map(val => `<td>${prfEscaparHtml(val)}</td>`).join("")}</tr>`)
        .join("");
}

function prfDescargarCorrerFechaCsv() {
    const { noins, filasCols, fechaIni, fechaFin, textoCsv } = prfConstruirCsvCargarCeros();

    if (!fechaIni || !fechaFin) {
        prfMostrarAviso("Selecciona fecha/hora de inicio y fin.");
        return;
    }
    if (fechaIni.getTime() > fechaFin.getTime()) {
        prfMostrarAviso("La fecha/hora de inicio debe ser menor o igual a la de fin.");
        return;
    }
    if (filasCols.length === 0) {
        prfMostrarAviso("No hay filas para descargar en ese rango.");
        return;
    }

    const nombreArchivo = `${noins || "ceros"}.csv`;
    const blob = new Blob([textoCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    prfMostrarAviso(`Descargado ${nombreArchivo} (${filasCols.length} filas en 0).`);
}

function prfAbrirModal({ badge = "Confirmación", titulo, mensaje, onAceptar, onCancelar = null }) {
    const modal = document.getElementById("prfModalConfirmacion");
    const elBadge = document.getElementById("prfModalBadge");
    const elTitulo = document.getElementById("prfModalTitulo");
    const elMensaje = document.getElementById("prfModalMensaje");

    if (!modal || !elTitulo || !elMensaje) {
        const ok = window.confirm(`${titulo}\n${mensaje}`);
        if (ok && typeof onAceptar === "function") {
            onAceptar();
        } else if (!ok && typeof onCancelar === "function") {
            onCancelar();
        }
        return;
    }

    _prfAccionModal = onAceptar;
    _prfCancelarModalAccion = onCancelar;
    if (elBadge) elBadge.textContent = badge;
    elTitulo.textContent = titulo;
    elMensaje.textContent = mensaje;

    modal.hidden = false;
    requestAnimationFrame(() => modal.classList.add("show"));
}

function prfCerrarModal(ejecutarCancelar = true) {
    const modal = document.getElementById("prfModalConfirmacion");
    const fnCancelar = _prfCancelarModalAccion;
    _prfAccionModal = null;
    _prfCancelarModalAccion = null;

    if (modal) {
        modal.classList.remove("show");
        setTimeout(() => {
            if (!modal.classList.contains("show")) {
                modal.hidden = true;
            }
        }, 180);
    }

    if (ejecutarCancelar && typeof fnCancelar === "function") {
        fnCancelar();
    }
}

function prfConfirmarModalAccion() {
    const fn = _prfAccionModal;
    prfCerrarModal(false);
    if (typeof fn === "function") fn();
}

function prfInicializarDropZone() {
    const zone = document.getElementById("prfDropZone");
    const input = document.getElementById("prfInputArchivo");
    if (!zone || !input) return;

    ["dragenter", "dragover"].forEach(ev => {
        zone.addEventListener(ev, (e) => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.add("drag-over");
        });
    });

    ["dragleave", "drop"].forEach(ev => {
        zone.addEventListener(ev, (e) => {
            e.preventDefault();
            e.stopPropagation();
            zone.classList.remove("drag-over");
        });
    });

    zone.addEventListener("drop", (e) => {
        const archivo = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
        if (archivo) {
            prfProcesarArchivo(archivo);
        }
    });

    zone.addEventListener("click", () => {
        input.value = "";
        input.click();
    });

    zone.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            input.value = "";
            input.click();
        }
    });
}

function prfManejarArchivoInput(inputEl) {
    const archivo = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (archivo) {
        prfProcesarArchivo(archivo);
    }
}

function prfExtraerSerieDesdeHojaInfo(libro) {
    const hojaInfo = libro.Sheets["Información General"] || libro.Sheets["Informacion General"];
    if (!hojaInfo) return "";

    const matriz = XLSX.utils.sheet_to_json(hojaInfo, { header: 1, defval: "", raw: false });
    for (const fila of matriz) {
        if (!Array.isArray(fila)) continue;
        const etiqueta = String(fila[0] ?? "").toLowerCase().trim();
        if (etiqueta.includes("no. serie") || etiqueta.includes("serie")) {
            const valor = String(fila[1] ?? "").replace(/\D+/g, "").trim();
            if (valor) return valor;
        }
    }
    return "";
}

function prfExtraerNumeroMedidor(nombreArchivo, nombreHoja, libro) {
    const baseArchivo = String(nombreArchivo || "").replace(/\.[^.]+$/, "");
    const matchInicio = baseArchivo.match(/^\s*(\d{4,})/);
    if (matchInicio) return matchInicio[1];

    const matchAny = baseArchivo.match(/\b(\d{5,})\b/);
    if (matchAny) return matchAny[1];

    if (libro) {
        const serieInfo = prfExtraerSerieDesdeHojaInfo(libro);
        if (serieInfo) return serieInfo;
    }

    const matchHoja = String(nombreHoja || "").match(/\b(\d{5,})\b/);
    if (matchHoja) return matchHoja[1];

    return "";
}

function prfSanitizarNombreBase(nombre) {
    const limpio = String(nombre ?? "")
        .replace(/\.csv$/i, "")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .trim();
    return limpio;
}

function prfObtenerNombreArchivoFinal() {
    const inputEl = document.getElementById("prfInputNombreArchivo");
    const manual = inputEl ? prfSanitizarNombreBase(inputEl.value) : "";
    if (manual) return `${manual}.csv`;

    const porDefecto = prfSanitizarNombreBase(prfNoinsActual) || "salida_prf";
    return `${porDefecto}.csv`;
}

function prfActualizarNombreArchivo(valor) {
    const limpio = prfSanitizarNombreBase(valor);
    prfNombreArchivoPersonalizado = Boolean(limpio);
    prfNombreSalidaActual = limpio ? `${limpio}.csv` : `${prfSanitizarNombreBase(prfNoinsActual) || "salida_prf"}.csv`;
}

function prfSincronizarInputNombreArchivo() {
    const inputEl = document.getElementById("prfInputNombreArchivo");
    if (!inputEl) return;

    if (!prfNombreArchivoPersonalizado) {
        inputEl.value = "";
        inputEl.placeholder = prfNoinsActual ? `Por defecto ${prfNoinsActual}` : "Por defecto No. Medidor";
    }
    prfNombreSalidaActual = prfObtenerNombreArchivoFinal();
}

function prfCambiarTipoMedidor() {
    const select = document.getElementById("prfTipoMedidor");
    const nuevaMarca = select ? select.value : "landys_zmy";
    const configNueva = PRF_CONFIG_MEDIDORES[nuevaMarca] || PRF_CONFIG_MEDIDORES.landys_zmy;

    if (prfArchivoCargado && prfFilas.length > 0 && nuevaMarca !== prfMarcaActiva) {
        const configAnterior = PRF_CONFIG_MEDIDORES[prfMarcaActiva] || PRF_CONFIG_MEDIDORES.landys_zmy;
        prfAbrirModal({
            badge: "Cambio de marca",
            titulo: "Cambiar marca del medidor",
            mensaje: `Estás cambiando de ${configAnterior.label} a ${configNueva.label}. Si continúas, se limpiará el archivo actual y los cambios no guardados. ¿Deseas continuar?`,
            onAceptar: () => {
                prfMarcaActiva = nuevaMarca;
                prfLimpiarEstadoSinConfirmar();
                prfRenderizarCabeceraTabla();
                prfRenderizarPreview();
                prfMostrarAviso(`Marca cambiada a ${configNueva.label}. Carga el nuevo archivo.`);
            },
            onCancelar: () => {
                if (select) select.value = prfMarcaActiva;
            }
        });
        return;
    }

    prfMarcaActiva = nuevaMarca;
    prfRenderizarCabeceraTabla();
    prfRenderizarPreview();
}

function prfActualizarNoinsManual(valor) {
    const soloNumeros = String(valor ?? "").replace(/\D+/g, "").trim();
    const inputEl = document.getElementById("prfInputNoins");
    if (inputEl && inputEl.value !== soloNumeros) {
        inputEl.value = soloNumeros;
    }

    prfNoinsActual = soloNumeros;
    for (const fila of prfFilas) {
        fila.noins = prfNoinsActual;
    }

    prfSincronizarInputNombreArchivo();
    prfRenderizarPreview();
}

function prfRenderizarCabeceraTabla() {
    const config = prfObtenerConfigActual();
    const tr = document.getElementById("prfCabeceraTabla");
    if (!tr) return;

    const cols = ["#", "Estado", "NOINS", "DATETIME", "NOINTERVALS", "FLAG", "NUM_LOG", ...config.canales];
    tr.innerHTML = cols.map(c => `<th>${prfEscaparHtml(c)}</th>`).join("");
}

function prfParsearFechaExcel(valor) {
    if (valor === null || valor === undefined || valor === "") return null;

    if (valor instanceof Date && !isNaN(valor.getTime())) {
        return new Date(valor.getFullYear(), valor.getMonth(), valor.getDate(), valor.getHours(), valor.getMinutes(), valor.getSeconds());
    }

    if (typeof valor === "number" && Number.isFinite(valor)) {
        const parsed = XLSX.SSF.parse_date_code(valor);
        if (parsed && parsed.y && parsed.m && parsed.d) {
            return new Date(
                parsed.y,
                parsed.m - 1,
                parsed.d,
                parsed.H || 0,
                parsed.M || 0,
                Math.floor(parsed.S || 0)
            );
        }
    }

    const txt = String(valor).replace(/[\u00a0\u202f]/g, " ").trim();
    if (!txt) return null;

    let m = txt.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?(?:\s*(AM|PM|a\.\s*m\.|p\.\s*m\.))?$/i);
    if (m) {
        const dia = parseInt(m[1], 10);
        const mes = parseInt(m[2], 10) - 1;
        const anio = parseInt(m[3], 10);
        let hora = m[4] ? parseInt(m[4], 10) : 0;
        const min = m[5] ? parseInt(m[5], 10) : 0;
        const seg = m[6] ? parseInt(m[6], 10) : 0;
        const mer = (m[7] || "").toLowerCase().replace(/[\s.]+/g, "");

        if (mer === "pm" && hora < 12) hora += 12;
        if (mer === "am" && hora === 12) hora = 0;

        const dt = new Date(anio, mes, dia, hora, min, seg);
        return isNaN(dt.getTime()) ? null : dt;
    }

    m = txt.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
    if (m) {
        const anio = parseInt(m[1], 10);
        const mes = parseInt(m[2], 10) - 1;
        const dia = parseInt(m[3], 10);
        const hora = m[4] ? parseInt(m[4], 10) : 0;
        const min = m[5] ? parseInt(m[5], 10) : 0;
        const seg = m[6] ? parseInt(m[6], 10) : 0;
        const dt = new Date(anio, mes, dia, hora, min, seg);
        return isNaN(dt.getTime()) ? null : dt;
    }

    const fallback = new Date(txt);
    return isNaN(fallback.getTime()) ? null : fallback;
}

function prfFormatearFechaSalida(fecha) {
    const pad = n => String(n).padStart(2, "0");
    const dia = pad(fecha.getDate());
    const mes = pad(fecha.getMonth() + 1);
    const anio = fecha.getFullYear();
    const hora = pad(fecha.getHours());
    const min = pad(fecha.getMinutes());
    return `${dia}/${mes}/${anio} ${hora}:${min}`;
}

function prfFormatearFechaFiltroDesdeDate(fecha) {
    const pad = n => String(n).padStart(2, "0");
    return `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()}`;
}

function prfFormatearFechaFiltroDesdeIso(isoStr) {
    const m = String(isoStr || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    if (!m) return "";
    return `${m[3]}/${m[2]}/${m[1]}`;
}

function prfLimpiarValorNumerico(val) {
    if (val === null || val === undefined || val === "") return "0";
    if (typeof val === "number") {
        if (!Number.isFinite(val)) return "0";
        return String(val);
    }

    let txt = String(val).replace(/[\u00a0\u202f]/g, " ").trim();
    if (!txt) return "0";

    if (/^-?\d{1,3}(\.\d{3})+(,\d+)?$/.test(txt)) {
        txt = txt.replace(/\./g, "").replace(",", ".");
    } else if (/^-?\d+,\d+$/.test(txt)) {
        txt = txt.replace(",", ".");
    } else if (/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(txt)) {
        txt = txt.replace(/,/g, "");
    }

    const num = Number(txt);
    if (Number.isFinite(num)) {
        return String(num);
    }

    const limpio = txt.replace(/[^\d.-]/g, "");
    return limpio || "0";
}

function prfEsValorCero(val) {
    const txt = String(val ?? "").trim();
    if (txt === "" || txt === "-") return false;
    const num = Number(txt.replace(",", "."));
    return Number.isFinite(num) && num === 0;
}

function prfDetectarEncabezados(matriz, config) {
    let idxFilaEncabezado = -1;
    let colFecha = -1;
    const colsCanales = new Array(config.canales.length).fill(-1);

    const maxScan = Math.min(matriz.length, 40);
    for (let r = 0; r < maxScan; r++) {
        const fila = matriz[r];
        if (!Array.isArray(fila)) continue;

        const celdasNorm = fila.map(c => String(c ?? "").replace(/[\u00a0\u202f\r\n]+/g, " ").trim().toLowerCase());

        let fechaFound = -1;
        celdasNorm.forEach((c, idx) => {
            if (fechaFound === -1 && (config.obisFecha.some(ob => c.includes(ob)) || c.includes("fecha") || c.includes("date") || c.includes("time") || c.includes("timestamp"))) {
                fechaFound = idx;
            }
        });

        const canalFound = new Array(config.canales.length).fill(-1);
        let coincidenciasCanales = 0;

        config.canalesPatterns.forEach((patterns, cIdx) => {
            for (let colIdx = 0; colIdx < celdasNorm.length; colIdx++) {
                if (canalFound[cIdx] !== -1) break;
                const cell = celdasNorm[colIdx];
                if (!cell) continue;
                if (patterns.some(pat => cell.includes(pat))) {
                    canalFound[cIdx] = colIdx;
                    coincidenciasCanales++;
                }
            }
        });

        if (fechaFound !== -1 && coincidenciasCanales >= 1) {
            idxFilaEncabezado = r;
            colFecha = fechaFound;
            for (let i = 0; i < canalFound.length; i++) {
                colsCanales[i] = canalFound[i];
            }
            break;
        }
    }

    return { idxFilaEncabezado, colFecha, colsCanales };
}

function prfDetectarEstructuraSinEncabezado(matriz, config) {
    for (let r = 0; r < matriz.length; r++) {
        const fila = matriz[r];
        if (!Array.isArray(fila)) continue;

        let colFecha = -1;
        for (let c = 0; c < fila.length; c++) {
            if (prfParsearFechaExcel(fila[c])) {
                colFecha = c;
                break;
            }
        }

        if (colFecha !== -1) {
            const colsCanales = [];
            for (let i = 0; i < config.canales.length; i++) {
                const candidateCol = colFecha + 1 + i;
                colsCanales.push(candidateCol < fila.length ? candidateCol : -1);
            }
            return { idxFilaInicio: r, colFecha, colsCanales };
        }
    }

    return { idxFilaInicio: -1, colFecha: -1, colsCanales: [] };
}

function prfDetectarIntervaloMinutos(filasOrdenadas) {
    if (!Array.isArray(filasOrdenadas) || filasOrdenadas.length < 2) {
        return 15;
    }

    const conteoDiffs = new Map();
    for (let i = 1; i < filasOrdenadas.length; i++) {
        const diffMin = Math.round((filasOrdenadas[i].fechaAjustada.getTime() - filasOrdenadas[i - 1].fechaAjustada.getTime()) / 60000);
        if (diffMin > 0 && diffMin <= 1440) {
            conteoDiffs.set(diffMin, (conteoDiffs.get(diffMin) || 0) + 1);
        }
    }

    if (conteoDiffs.size === 0) return 15;

    let mejorDiff = 15;
    let mejorCount = -1;
    for (const [diff, count] of conteoDiffs.entries()) {
        if (count > mejorCount || (count === mejorCount && diff < mejorDiff)) {
            mejorCount = count;
            mejorDiff = diff;
        }
    }

    return mejorDiff;
}

function prfExpandirConFaltantes(filasBase, intervaloMin, noins, config) {
    if (!Array.isArray(filasBase) || filasBase.length === 0) return [];

    const ordenadas = [...filasBase].sort((a, b) => a.fechaAjustada.getTime() - b.fechaAjustada.getTime());
    const pasoMs = intervaloMin * 60 * 1000;
    const porTimestamp = new Map();

    for (const f of ordenadas) {
        const ts = f.fechaAjustada.getTime();
        if (!porTimestamp.has(ts)) {
            porTimestamp.set(ts, {
                ...f,
                esFaltante: false,
                rellenadoManual: false,
                rellenadoAutomatico: false
            });
        }
    }

    const inicioTs = ordenadas[0].fechaAjustada.getTime();
    const finTs = ordenadas[ordenadas.length - 1].fechaAjustada.getTime();
    const totalEsperados = Math.floor((finTs - inicioTs) / pasoMs) + 1;

    if (totalEsperados > 250000) {
        prfMostrarAviso("El rango de fechas es muy amplio para expandir intervalos faltantes.");
        return ordenadas.map(f => ({
            ...f,
            esFaltante: false,
            rellenadoManual: false,
            rellenadoAutomatico: false
        }));
    }

    const expandidas = [];
    for (let ts = inicioTs; ts <= finTs; ts += pasoMs) {
        const existente = porTimestamp.get(ts);
        if (existente) {
            expandidas.push(existente);
        } else {
            const dt = new Date(ts);
            expandidas.push({
                noins,
                fechaAjustada: dt,
                fechaTexto: prfFormatearFechaSalida(dt),
                nointervals: String(intervaloMin),
                flag: "0",
                numLog: "1",
                canales: config.canales.map(() => ""),
                esFaltante: true,
                rellenadoManual: false,
                rellenadoAutomatico: false
            });
        }
    }

    return expandidas;
}

function prfFilaEstaRellenada(fila) {
    if (!fila || !fila.esFaltante) return false;
    return fila.canales.some(v => String(v ?? "").trim() !== "");
}

function prfFilaTieneRellenoNoCero(fila) {
    if (!prfFilaEstaRellenada(fila)) return false;
    return fila.canales.some(v => {
        const txt = String(v ?? "").trim();
        return txt !== "" && !prfEsValorCero(txt);
    });
}

function prfFilaEsFaltantePendiente(fila) {
    return Boolean(fila && fila.esFaltante && !prfFilaEstaRellenada(fila));
}

function prfContarEstadisticas() {
    let faltantesPendientes = 0;
    let rellenados = 0;
    let rellenoNoCero = 0;

    for (const f of prfFilas) {
        if (prfFilaEsFaltantePendiente(f)) {
            faltantesPendientes++;
        } else if (prfFilaEstaRellenada(f)) {
            rellenados++;
            if (prfFilaTieneRellenoNoCero(f)) {
                rellenoNoCero++;
            }
        }
    }

    return {
        total: prfFilas.length,
        faltantesPendientes,
        rellenados,
        rellenoNoCero
    };
}

function prfActualizarContadoresFiltro() {
    const stats = prfContarEstadisticas();

    const elTodos = document.getElementById("prfCountTodos");
    const elFalt = document.getElementById("prfCountFaltantes");
    const elRell = document.getElementById("prfCountRellenados");
    const elNoCero = document.getElementById("prfCountNoCero");

    if (elTodos) elTodos.textContent = String(stats.total);
    if (elFalt) elFalt.textContent = String(stats.faltantesPendientes);
    if (elRell) elRell.textContent = String(stats.rellenados);
    if (elNoCero) elNoCero.textContent = String(stats.rellenoNoCero);

    document.querySelectorAll(".prf-chip-btn[data-filtro]").forEach(btn => {
        const modo = btn.getAttribute("data-filtro");
        btn.classList.toggle("is-active", modo === prfFiltroEstado);
    });
}

function prfConfigurarLimitesCalendario() {
    const inputFecha = document.getElementById("prfInputFechaFiltro");
    if (!inputFecha) return;

    if (!prfFilas.length) {
        inputFecha.removeAttribute("min");
        inputFecha.removeAttribute("max");
        return;
    }

    const toIsoDate = (dt) => {
        const pad = n => String(n).padStart(2, "0");
        return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}`;
    };

    const minIso = toIsoDate(prfFilas[0].fechaAjustada);
    const maxIso = toIsoDate(prfFilas[prfFilas.length - 1].fechaAjustada);

    inputFecha.min = minIso;
    inputFecha.max = maxIso;

    if (inputFecha.value) {
        if (inputFecha.value < minIso) inputFecha.value = minIso;
        if (inputFecha.value > maxIso) inputFecha.value = maxIso;
        prfFiltroFechaTexto = prfFormatearFechaFiltroDesdeIso(inputFecha.value);
    }
}

function prfCambiarFiltroEstado(nuevoEstado) {
    prfFiltroEstado = nuevoEstado || "todos";
    if (prfFiltroEstado !== "no_cero") {
        _prfIndiceCicloNoCero = 0;
    }
    prfActualizarContadoresFiltro();
    prfRenderizarPreview();
}

function prfCambiarFechaFiltro(valorIso) {
    const inputFecha = document.getElementById("prfInputFechaFiltro");
    if (!valorIso) {
        prfFiltroFechaTexto = "";
        prfRenderizarPreview();
        return;
    }

    let fechaAjustadaIso = valorIso;
    if (inputFecha?.min && fechaAjustadaIso < inputFecha.min) {
        fechaAjustadaIso = inputFecha.min;
    }
    if (inputFecha?.max && fechaAjustadaIso > inputFecha.max) {
        fechaAjustadaIso = inputFecha.max;
    }

    if (inputFecha && inputFecha.value !== fechaAjustadaIso) {
        inputFecha.value = fechaAjustadaIso;
    }

    prfFiltroFechaTexto = prfFormatearFechaFiltroDesdeIso(fechaAjustadaIso);
    prfRenderizarPreview();
}

function prfResetearFiltrosTabla() {
    prfFiltroEstado = "todos";
    prfFiltroFechaTexto = "";
    _prfIndiceCicloNoCero = 0;

    const inputFecha = document.getElementById("prfInputFechaFiltro");
    if (inputFecha) inputFecha.value = "";

    prfActualizarContadoresFiltro();
    prfRenderizarPreview();
}

function prfFilaCumpleFiltros(fila) {
    if (prfFiltroEstado === "faltantes" && !prfFilaEsFaltantePendiente(fila)) {
        return false;
    }
    if (prfFiltroEstado === "rellenados" && !prfFilaEstaRellenada(fila)) {
        return false;
    }
    if (prfFiltroEstado === "no_cero" && !prfFilaTieneRellenoNoCero(fila)) {
        return false;
    }

    if (prfFiltroFechaTexto) {
        const fechaFila = String(fila.fechaTexto || "").slice(0, 10);
        if (fechaFila !== prfFiltroFechaTexto) {
            return false;
        }
    }

    return true;
}

function prfActualizarResumen() {
    const config = prfObtenerConfigActual();
    const panelResumen = document.getElementById("prfPanelResumen");
    const badge = document.getElementById("prfEstadoBadge");

    if (!prfArchivoCargado || prfFilas.length === 0) {
        if (panelResumen) panelResumen.hidden = true;
        if (badge) badge.textContent = "Sin archivo cargado";
        return;
    }

    if (panelResumen) panelResumen.hidden = prfModoActual !== "excel";
    if (badge) badge.textContent = `${config.label} · ${prfFilas.length} intervalos`;

    const stats = prfContarEstadisticas();

    const elArchivo = document.getElementById("prfStatArchivo");
    const elFilas = document.getElementById("prfStatFilas");
    const elIntervalo = document.getElementById("prfStatIntervalo");
    const elRango = document.getElementById("prfStatRango");
    const elFaltantes = document.getElementById("prfStatFaltantes");

    if (elArchivo) elArchivo.textContent = `Archivo: ${prfNombreArchivoOrigen || "—"}`;
    if (elFilas) elFilas.textContent = `Registros: ${stats.total}`;
    if (elIntervalo) elIntervalo.textContent = `Intervalo: ${prfIntervaloActual} min`;
    if (elRango) {
        const ini = prfFilas[0]?.fechaTexto || "—";
        const fin = prfFilas[prfFilas.length - 1]?.fechaTexto || "—";
        elRango.textContent = `Rango: ${ini} → ${fin}`;
    }
    if (elFaltantes) {
        elFaltantes.textContent = `Faltantes: ${stats.faltantesPendientes}`;
    }

    const alertaFalt = document.getElementById("prfAlertaFaltantes");
    const textoFalt = document.getElementById("prfTextoFaltantes");
    if (alertaFalt && textoFalt) {
        if (stats.faltantesPendientes > 0) {
            textoFalt.textContent = `Se detectaron ${stats.faltantesPendientes} intervalos faltantes en la serie (resaltados en rojo).`;
            alertaFalt.hidden = false;
        } else {
            alertaFalt.hidden = true;
        }
    }

    const alertaNoCero = document.getElementById("prfAlertaNoCero");
    const textoNoCero = document.getElementById("prfTextoNoCero");
    if (alertaNoCero && textoNoCero) {
        if (stats.rellenoNoCero > 0) {
            textoNoCero.textContent = `Atención: hay ${stats.rellenoNoCero} ${stats.rellenoNoCero === 1 ? "fila rellenada" : "filas rellenadas"} con valores distintos de 0.`;
            alertaNoCero.hidden = false;
        } else {
            alertaNoCero.hidden = true;
        }
    }

    prfActualizarContadoresFiltro();
    prfConfigurarLimitesCalendario();
}

async function prfProcesarArchivo(archivo) {
    if (!archivo) return;

    if (typeof XLSX === "undefined") {
        prfMostrarAviso("No se cargó la librería XLSX para leer archivos Excel.");
        return;
    }

    const nombreLower = String(archivo.name || "").toLowerCase();
    if (!nombreLower.endsWith(".xlsx") && !nombreLower.endsWith(".xls")) {
        prfMostrarAviso("Selecciona un archivo de Excel válido (.xlsx o .xls).");
        return;
    }

    const config = prfObtenerConfigActual();

    try {
        const buffer = await archivo.arrayBuffer();
        const libro = XLSX.read(buffer, { type: "array", cellDates: true });

        if (!libro.SheetNames || libro.SheetNames.length === 0) {
            prfMostrarAviso("El archivo Excel no contiene hojas.");
            return;
        }

        let elegida = null;
        for (const nombreHoja of libro.SheetNames) {
            const hoja = libro.Sheets[nombreHoja];
            const matriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: "", raw: true });
            if (!Array.isArray(matriz) || matriz.length === 0) continue;

            const detConEnc = prfDetectarEncabezados(matriz, config);
            if (detConEnc.idxFilaEncabezado !== -1 && detConEnc.colFecha !== -1) {
                elegida = {
                    nombreHoja,
                    matriz,
                    idxInicioDatos: detConEnc.idxFilaEncabezado + 1,
                    colFecha: detConEnc.colFecha,
                    colsCanales: detConEnc.colsCanales
                };
                break;
            }

            const detSinEnc = prfDetectarEstructuraSinEncabezado(matriz, config);
            if (detSinEnc.idxFilaInicio !== -1 && detSinEnc.colFecha !== -1) {
                elegida = {
                    nombreHoja,
                    matriz,
                    idxInicioDatos: detSinEnc.idxFilaInicio,
                    colFecha: detSinEnc.colFecha,
                    colsCanales: detSinEnc.colsCanales
                };
                break;
            }
        }

        if (!elegida) {
            prfMostrarAviso(`No se encontraron columnas de fecha/canales compatibles con ${config.label}.`);
            return;
        }

        const noinsDetectado = prfExtraerNumeroMedidor(archivo.name, elegida.nombreHoja, libro);
        const inputNoinsEl = document.getElementById("prfInputNoins");

        if (noinsDetectado) {
            prfNoinsActual = noinsDetectado;
            if (inputNoinsEl) inputNoinsEl.value = noinsDetectado;
        } else {
            const manualActual = inputNoinsEl ? inputNoinsEl.value.replace(/\D+/g, "").trim() : "";
            prfNoinsActual = manualActual;
        }

        prfNombreArchivoOrigen = archivo.name;
        prfSincronizarInputNombreArchivo();

        const filasBase = [];
        for (let r = elegida.idxInicioDatos; r < elegida.matriz.length; r++) {
            const fila = elegida.matriz[r];
            if (!Array.isArray(fila)) continue;

            const fechaOriginal = prfParsearFechaExcel(fila[elegida.colFecha]);
            if (!fechaOriginal) continue;

            const fechaAjustada = new Date(fechaOriginal.getTime() + PRF_DESFASE_MINUTOS * 60000);

            const valoresCanales = elegida.colsCanales.map(colIdx => {
                if (colIdx === -1 || colIdx >= fila.length) return "0";
                return prfLimpiarValorNumerico(fila[colIdx]);
            });

            filasBase.push({
                noins: prfNoinsActual,
                fechaAjustada,
                fechaTexto: prfFormatearFechaSalida(fechaAjustada),
                nointervals: "15",
                flag: "0",
                numLog: "1",
                canales: valoresCanales
            });
        }

        if (filasBase.length === 0) {
            prfMostrarAviso("No se encontraron filas con fechas válidas en el archivo.");
            return;
        }

        filasBase.sort((a, b) => a.fechaAjustada.getTime() - b.fechaAjustada.getTime());
        prfIntervaloActual = prfDetectarIntervaloMinutos(filasBase);

        for (const f of filasBase) {
            f.nointervals = String(prfIntervaloActual);
        }

        prfFilas = prfExpandirConFaltantes(filasBase, prfIntervaloActual, prfNoinsActual, config);
        prfArchivoCargado = true;
        prfFiltroEstado = "todos";
        prfFiltroFechaTexto = "";
        _prfIndiceCicloNoCero = 0;

        const inputFechaFiltro = document.getElementById("prfInputFechaFiltro");
        if (inputFechaFiltro) inputFechaFiltro.value = "";

        prfRenderizarCabeceraTabla();
        prfActualizarResumen();
        prfRenderizarPreview();

        const stats = prfContarEstadisticas();
        prfMostrarAviso(
            `Cargados ${stats.total} intervalos (${config.label}, -15 min${stats.faltantesPendientes ? `, ${stats.faltantesPendientes} faltantes` : ""}).`
        );
    } catch (err) {
        console.error("Error procesando Excel PRF:", err);
        prfMostrarAviso("Ocurrió un error al leer el archivo Excel.");
    } finally {
        const input = document.getElementById("prfInputArchivo");
        if (input) input.value = "";
    }
}

function prfActualizarValorCanalFaltante(idxFila, idxCanal, nuevoValor) {
    const fila = prfFilas[idxFila];
    if (!fila || !fila.esFaltante) return;

    const txt = String(nuevoValor ?? "").trim();
    if (txt === "") {
        fila.canales[idxCanal] = "";
    } else {
        fila.canales[idxCanal] = prfLimpiarValorNumerico(txt);
    }

    const tieneAlgunValor = fila.canales.some(v => String(v ?? "").trim() !== "");
    fila.rellenadoManual = tieneAlgunValor;
    if (!tieneAlgunValor) {
        fila.rellenadoAutomatico = false;
    }

    prfActualizarResumen();
    prfRenderizarPreview();
}

function prfRellenarFilaConCero(idxFila) {
    const fila = prfFilas[idxFila];
    if (!fila || !fila.esFaltante) return;

    fila.canales = fila.canales.map(() => "0");
    fila.rellenadoManual = true;
    fila.rellenadoAutomatico = false;

    prfActualizarResumen();
    prfRenderizarPreview();
    prfMostrarAviso(`Intervalo ${fila.fechaTexto} rellenado con 0.`);
}

function prfSolicitarRellenarAutomaticoConCero() {
    const stats = prfContarEstadisticas();
    if (stats.faltantesPendientes === 0) {
        prfMostrarAviso("No hay intervalos faltantes pendientes por rellenar.");
        return;
    }

    prfAbrirModal({
        badge: "Relleno automático",
        titulo: "Rellenar faltantes con 0",
        mensaje: `Se rellenarán ${stats.faltantesPendientes} intervalos faltantes con valor 0 en todos los canales. ¿Deseas continuar?`,
        onAceptar: () => {
            for (const fila of prfFilas) {
                if (prfFilaEsFaltantePendiente(fila)) {
                    fila.canales = fila.canales.map(() => "0");
                    fila.rellenadoAutomatico = true;
                    fila.rellenadoManual = false;
                }
            }
            prfActualizarResumen();
            prfRenderizarPreview();
            prfMostrarAviso(`Se rellenaron ${stats.faltantesPendientes} intervalos faltantes con 0.`);
        }
    });
}

function prfIrAPrimerFaltante() {
    const idx = prfFilas.findIndex(f => prfFilaEsFaltantePendiente(f));
    if (idx === -1) {
        prfMostrarAviso("No hay intervalos faltantes pendientes.");
        return;
    }

    if (prfFiltroEstado !== "todos" && prfFiltroEstado !== "faltantes") {
        prfFiltroEstado = "todos";
        prfActualizarContadoresFiltro();
        prfRenderizarPreview();
    }

    const filaEl = document.querySelector(`#prfTablaPreview tbody tr[data-fila-idx="${idx}"]`);
    if (filaEl) {
        filaEl.scrollIntoView({ behavior: "smooth", block: "center" });
        const primerInput = filaEl.querySelector("input.prf-input-celda");
        if (primerInput) primerInput.focus();
    }
}

function prfIrARellenoNoCero() {
    const indicesNoCero = [];
    prfFilas.forEach((f, i) => {
        if (prfFilaTieneRellenoNoCero(f)) indicesNoCero.push(i);
    });

    if (indicesNoCero.length === 0) {
        prfMostrarAviso("No hay filas rellenadas con valores distintos de 0.");
        return;
    }

    const idx = indicesNoCero[_prfIndiceCicloNoCero % indicesNoCero.length];
    _prfIndiceCicloNoCero++;

    if (prfFiltroEstado !== "todos" && prfFiltroEstado !== "no_cero") {
        prfFiltroEstado = "todos";
        prfActualizarContadoresFiltro();
        prfRenderizarPreview();
    }

    const filaEl = document.querySelector(`#prfTablaPreview tbody tr[data-fila-idx="${idx}"]`);
    if (filaEl) {
        filaEl.scrollIntoView({ behavior: "smooth", block: "center" });
    }
}

function prfRenderizarPreview() {
    const config = prfObtenerConfigActual();
    const tbody = document.querySelector("#prfTablaPreview tbody");
    const contador = document.getElementById("prfContadorPreview");
    const totalCols = 7 + config.canales.length;

    if (!tbody) return;

    if (!prfArchivoCargado || prfFilas.length === 0) {
        if (contador) contador.textContent = "0 filas";
        tbody.innerHTML = `<tr><td colspan="${totalCols}" class="empty-msg">Carga un archivo Excel del nativo para ver la vista previa.</td></tr>`;
        return;
    }

    const filasFiltradas = prfFilas
        .map((fila, idxOriginal) => ({ fila, idxOriginal }))
        .filter(({ fila }) => prfFilaCumpleFiltros(fila));

    if (contador) {
        contador.textContent = filasFiltradas.length === prfFilas.length
            ? `${prfFilas.length} filas`
            : `${filasFiltradas.length} de ${prfFilas.length} filas`;
    }

    if (filasFiltradas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="${totalCols}" class="empty-msg">No hay filas que coincidan con el filtro seleccionado.</td></tr>`;
        return;
    }

    tbody.innerHTML = filasFiltradas.map(({ fila, idxOriginal }) => {
        const estaRellenada = prfFilaEstaRellenada(fila);
        const tieneNoCero = prfFilaTieneRellenoNoCero(fila);

        let claseFila = "";
        let estadoHtml = `<span class="prf-bloqueado-txt">OK</span>`;

        if (fila.esFaltante && !estaRellenada) {
            claseFila = "prf-fila-faltante";
            estadoHtml = `<button type="button" class="btn btn-outline btn-sm" onclick="prfRellenarFilaConCero(${idxOriginal})">Rellenar 0</button>`;
        } else if (fila.esFaltante && tieneNoCero) {
            claseFila = "prf-fila-rellenada-no-cero";
            estadoHtml = `<span class="pill pill-alert">Relleno ≠ 0</span>`;
        } else if (fila.esFaltante && estaRellenada) {
            estadoHtml = `<span class="pill">Rellenado</span>`;
        }

        const celdasCanales = config.canales.map((_, cIdx) => {
            const val = fila.canales[cIdx] ?? (fila.esFaltante ? "" : "0");
            if (fila.esFaltante) {
                return `
                    <td>
                        <input
                            type="text"
                            inputmode="decimal"
                            class="prf-input-celda"
                            value="${prfEscaparHtml(val)}"
                            placeholder="0"
                            onchange="prfActualizarValorCanalFaltante(${idxOriginal}, ${cIdx}, this.value)"
                        >
                    </td>
                `;
            }
            return `<td>${prfEscaparHtml(val === "" ? "0" : val)}</td>`;
        }).join("");

        return `
            <tr class="${claseFila}" data-fila-idx="${idxOriginal}">
                <td><strong>${idxOriginal + 1}</strong></td>
                <td>${estadoHtml}</td>
                <td>${prfEscaparHtml(fila.noins || prfNoinsActual)}</td>
                <td>${prfEscaparHtml(fila.fechaTexto)}</td>
                <td>${prfEscaparHtml(fila.nointervals)}</td>
                <td>${prfEscaparHtml(fila.flag)}</td>
                <td>${prfEscaparHtml(fila.numLog)}</td>
                ${celdasCanales}
            </tr>
        `;
    }).join("");
}

function prfConstruirContenidoCsv() {
    const config = prfObtenerConfigActual();
    const encabezado = ["NOINS", "DATETIME", "NOINTERVALS", "FLAG", "NUM_LOG", ...config.canales].join(";");

    const lineas = prfFilas.map(fila => {
        const noinsVal = fila.noins || prfNoinsActual || "";
        const canalesCsv = config.canales.map((_, cIdx) => {
            const rawVal = fila.canales[cIdx];
            const limpio = String(rawVal ?? "").trim();
            if (limpio === "") return "0";
            return prfLimpiarValorNumerico(limpio);
        });

        return [
            noinsVal,
            fila.fechaTexto,
            fila.nointervals || String(prfIntervaloActual),
            fila.flag || "0",
            fila.numLog || "1",
            ...canalesCsv
        ].join(";");
    });

    return `${encabezado}\r\n${lineas.join("\r\n")}\r\n`;
}

function prfEjecutarDescargaCsv() {
    const contenido = prfConstruirContenidoCsv();
    const nombreArchivo = prfObtenerNombreArchivoFinal();
    prfNombreSalidaActual = nombreArchivo;

    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    prfMostrarAviso(`Archivo ${nombreArchivo} descargado (${prfFilas.length} filas).`);
}

function prfSolicitarDescargaCsv() {
    if (!prfArchivoCargado || prfFilas.length === 0) {
        prfMostrarAviso("Primero carga un archivo Excel para generar el CSV.");
        return;
    }

    const stats = prfContarEstadisticas();

    if (stats.faltantesPendientes > 0) {
        prfAbrirModal({
            badge: "Intervalos faltantes",
            titulo: "Hay intervalos faltantes sin rellenar",
            mensaje: `Aún hay ${stats.faltantesPendientes} intervalos faltantes sin rellenar (se exportarán con 0 si continúas). ¿Deseas descargar el CSV de todas formas?`,
            onAceptar: () => {
                if (prfContarEstadisticas().rellenoNoCero > 0) {
                    prfPedirConfirmacionRellenoNoCero(() => prfEjecutarDescargaCsv());
                } else {
                    prfEjecutarDescargaCsv();
                }
            }
        });
        return;
    }

    if (stats.rellenoNoCero > 0) {
        prfPedirConfirmacionRellenoNoCero(() => prfEjecutarDescargaCsv());
        return;
    }

    prfEjecutarDescargaCsv();
}

function prfPedirConfirmacionRellenoNoCero(onContinuar) {
    const stats = prfContarEstadisticas();
    prfAbrirModal({
        badge: "Valores distintos de 0",
        titulo: "Intervalos rellenados con valores ≠ 0",
        mensaje: `Hay ${stats.rellenoNoCero} ${stats.rellenoNoCero === 1 ? "intervalo faltante rellenado" : "intervalos faltantes rellenados"} con un valor distinto de 0. ¿Estás seguro de exportar el CSV así?`,
        onAceptar: onContinuar
    });
}

function prfLimpiarEstadoSinConfirmar() {
    prfFilas = [];
    prfNoinsActual = "";
    prfNombreSalidaActual = "";
    prfNombreArchivoPersonalizado = false;
    prfNombreArchivoOrigen = "";
    prfArchivoCargado = false;
    prfFiltroEstado = "todos";
    prfFiltroFechaTexto = "";
    _prfIndiceCicloNoCero = 0;

    const inpFile = document.getElementById("prfInputArchivo");
    if (inpFile) inpFile.value = "";
    const inpNoins = document.getElementById("prfInputNoins");
    if (inpNoins) inpNoins.value = "";
    const inpNombre = document.getElementById("prfInputNombreArchivo");
    if (inpNombre) inpNombre.value = "";
    const inpFecha = document.getElementById("prfInputFechaFiltro");
    if (inpFecha) inpFecha.value = "";

    prfActualizarResumen();
    prfActualizarContadoresFiltro();
    prfConfigurarLimitesCalendario();
    prfRenderizarPreview();
}

function prfLimpiarTodo() {
    if (!prfArchivoCargado && prfFilas.length === 0) {
        prfLimpiarEstadoSinConfirmar();
        prfMostrarAviso("Todo limpio.");
        return;
    }

    prfAbrirModal({
        badge: "Limpiar todo",
        titulo: "Limpiar datos cargados",
        mensaje: "¿Deseas limpiar el archivo cargado, la vista previa y los cambios realizados?",
        onAceptar: () => {
            prfLimpiarEstadoSinConfirmar();
            prfMostrarAviso("Todo limpio.");
        }
    });
}

function prfEscaparHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}
