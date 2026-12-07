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
    prfInicializarFechaCorrerDefecto();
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
        prfActualizarVistaCorrerFecha();
    }
}

function prfInicializarFechaCorrerDefecto() {
    const input = document.getElementById("prfCorrerFechaHora");
    if (!input || input.value) return;
    const ahora = new Date();
    const yyyy = String(ahora.getFullYear());
    const mm = String(ahora.getMonth() + 1).padStart(2, "0");
    const dd = String(ahora.getDate()).padStart(2, "0");
    const hh = String(ahora.getHours()).padStart(2, "0");
    const min = String(ahora.getMinutes()).padStart(2, "0");
    input.value = `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

function prfSanitizarCorrerNoins(valor) {
    const soloNumeros = String(valor ?? "").replace(/\D+/g, "");
    const input = document.getElementById("prfCorrerNoins");
    if (input && input.value !== soloNumeros) {
        input.value = soloNumeros;
    }
    prfActualizarVistaCorrerFecha();
}

function prfFormatearFechaHoraCorrer(valorIso) {
    const limpio = String(valorIso ?? "").trim();
    const m = limpio.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
    if (!m) return "";
    return `${m[3]}/${m[2]}/${m[1]} ${m[4]}:${m[5]}`;
}

function prfConstruirCsvCorrerFecha() {
    const marcaKey = document.getElementById("prfCorrerMarca")?.value || "landys_zmx";
    const config = PRF_CONFIG_MEDIDORES[marcaKey] || PRF_CONFIG_MEDIDORES.landys_zmx;
    const noins = (document.getElementById("prfCorrerNoins")?.value || "").replace(/\D+/g, "").trim();
    const fechaHoraIso = document.getElementById("prfCorrerFechaHora")?.value || "";
    const fechaHoraFmt = prfFormatearFechaHoraCorrer(fechaHoraIso);

    const encabezadoCols = ["NOINS", "DATETIME", "NOINTERVALS", "FLAG", "NUM_LOG", ...config.canales];
    const ceros = config.canales.map(() => "0");
    const filaCols = [noins, fechaHoraFmt, "15", "0", "1", ...ceros];

    const encabezado = encabezadoCols.join(";");
    const fila = filaCols.join(";");

    return {
        noins,
        fechaHoraFmt,
        encabezadoCols,
        filaCols,
        textoCsv: `${encabezado}\r\n${fila}\r\n`
    };
}

function prfActualizarVistaCorrerFecha() {
    const trHead = document.getElementById("prfCabeceraCorrer");
    const tbody = document.getElementById("prfCuerpoCorrer");
    if (!trHead || !tbody) return;

    const { encabezadoCols, filaCols } = prfConstruirCsvCorrerFecha();
    trHead.innerHTML = encabezadoCols.map(col => `<th>${prfEscaparHtml(col)}</th>`).join("");
    tbody.innerHTML = `<tr>${filaCols.map(val => `<td>${prfEscaparHtml(val)}</td>`).join("")}</tr>`;
}

function prfDescargarCorrerFechaCsv() {
    const { noins, fechaHoraFmt, textoCsv } = prfConstruirCsvCorrerFecha();
    if (!noins) {
        prfMostrarAviso("Ingresa el número de medidor (NOINS).");
        return;
    }
    if (!fechaHoraFmt) {
        prfMostrarAviso("Selecciona la fecha y hora.");
        return;
    }

    const nombreArchivo = `${noins}.csv`;
    const blob = new Blob([textoCsv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = nombreArchivo;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    prfMostrarAviso(`Descargado ${nombreArchivo} (${fechaHoraFmt}).`);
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
    const baseArchivo = String(nombreArchivo || "").replace(/\.[^.]+$/, "").trim();
    const matchInicio = baseArchivo.match(/^(\d{5,})/);
    if (matchInicio) return matchInicio[1];

    const hojaLimpia = String(nombreHoja || "").trim();
    const matchHoja = hojaLimpia.match(/(\d{7,})$/);
    if (matchHoja) return matchHoja[1];

    const matchArchivo = baseArchivo.match(/(\d{6,})/);
    if (matchArchivo) return matchArchivo[1];

    if (libro) {
        const serieInfo = prfExtraerSerieDesdeHojaInfo(libro);
        if (serieInfo) return serieInfo;
    }

    return "";
}

function prfFormatearDesdeTs(ts) {
    const d = new Date(ts);
    const dd = String(d.getDate()).padStart(2, "0");
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const yyyy = String(d.getFullYear());
    const hh = String(d.getHours()).padStart(2, "0");
    const min = String(d.getMinutes()).padStart(2, "0");
    return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
}

function prfFormatearInputDate(ts) {
    const d = new Date(ts);
    const yyyy = String(d.getFullYear());
    const mm = String(d.getMonth() + 1).padStart(2, "0");
    const dd = String(d.getDate()).padStart(2, "0");
    return `${yyyy}-${mm}-${dd}`;
}

function prfParsearFechaNativo(valorCelda) {
    if (valorCelda === null || valorCelda === undefined) return null;

    let tsBase = null;

    if (valorCelda instanceof Date && !isNaN(valorCelda.getTime())) {
        tsBase = new Date(
            valorCelda.getFullYear(),
            valorCelda.getMonth(),
            valorCelda.getDate(),
            valorCelda.getHours(),
            valorCelda.getMinutes()
        ).getTime();
    } else {
        const limpia = String(valorCelda)
            .replace(/[\u00a0\u202f]/g, " ")
            .replace(/\(0x[0-9a-f]+\)/gi, "")
            .trim();

        let m = limpia.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})\s+(\d{1,2}):(\d{2})/);
        if (m) {
            tsBase = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5])).getTime();
        } else {
            m = limpia.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+(\d{1,2}):(\d{2})/);
            if (m) {
                tsBase = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]), Number(m[4]), Number(m[5])).getTime();
            }
        }
    }

    if (tsBase === null || Number.isNaN(tsBase)) return null;

    const tsCorregido = tsBase + PRF_DESFASE_MINUTOS * 60000;
    return {
        texto: prfFormatearDesdeTs(tsCorregido),
        ts: tsCorregido
    };
}

function prfEsCero(valor) {
    const limpio = String(valor ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
    return limpio === "" || /^0+([.,]0+)?$/.test(limpio);
}

function prfNormalizarValorCanal(valor) {
    if (valor === null || valor === undefined) return "0";
    const limpio = String(valor).replace(/[\u00a0\u202f]/g, " ").trim();
    if (prfEsCero(limpio)) {
        return "0";
    }
    return limpio;
}

function prfDetectarIntervalo(registros) {
    if (!Array.isArray(registros) || registros.length < 2) return 15;
    const conteo = new Map();
    for (let i = 1; i < Math.min(registros.length, 120); i++) {
        const diffMin = Math.round((registros[i].ts - registros[i - 1].ts) / 60000);
        if (diffMin > 0 && diffMin <= 1440) {
            conteo.set(diffMin, (conteo.get(diffMin) || 0) + 1);
        }
    }
    let mejor = 15;
    let maxFreq = 0;
    for (const [min, freq] of conteo.entries()) {
        if (freq > maxFreq) {
            maxFreq = freq;
            mejor = min;
        }
    }
    return mejor;
}

function prfBuscarColumnaPorPatrones(normFila, patrones, columnasUsadas) {
    for (const pat of patrones) {
        const p = String(pat).toLowerCase();
        const idx = normFila.findIndex((celda, cIdx) => !columnasUsadas.has(cIdx) && celda.includes(p));
        if (idx >= 0) return idx;
    }
    return -1;
}

function prfFilaPareceMetcom(normFila) {
    const tieneTensionCorriente =
        normFila.some(c => c.includes(":32.25.") || c.includes(":52.25.") || c.includes(":72.25.") || c.includes("tensión") || c.includes("tension")) &&
        normFila.some(c => c.includes(":31.25.") || c.includes(":51.25.") || c.includes(":71.25.") || c.includes("corriente"));
    return tieneTensionCorriente;
}

function prfParsearPorConfig(filasMatriz, config, libro) {
    let filaHeaderIdx = -1;
    let colFecha = -1;
    let colsCanales = [];

    const fechaPatrones = Array.isArray(config.obisFecha) ? config.obisFecha : [config.obisFecha];
    const tieneHojaMetcom = Boolean(libro && (libro.Sheets["Datos Perfil"] || libro.Sheets["Información General"] || libro.Sheets["Informacion General"]));

    for (let r = 0; r < Math.min(filasMatriz.length, 15); r++) {
        const fila = filasMatriz[r];
        if (!Array.isArray(fila)) continue;

        const norm = fila.map(c => String(c ?? "").replace(/[\u00a0\u202f]/g, " ").trim().toLowerCase());
        const idxFecha = prfBuscarColumnaPorPatrones(norm, fechaPatrones, new Set());
        if (idxFecha < 0) continue;

        const esMetcomFila = prfFilaPareceMetcom(norm) || (tieneHojaMetcom && norm.length >= 11);

        if (config.familia === "landys" && esMetcomFila) {
            throw new Error("El archivo corresponde a METCOM. Selecciona METCOM en la marca del medidor.");
        }

        if (config.familia === "metcom" && !esMetcomFila && norm.length < 11) {
            throw new Error("El archivo no corresponde a METCOM. Selecciona Landys ZMY o Landys ZMX.");
        }

        const usadas = new Set([idxFecha]);
        const encontrados = [];
        let ok = true;

        for (const grupoPatrones of config.canalesPatterns) {
            const idxCol = prfBuscarColumnaPorPatrones(norm, grupoPatrones, usadas);
            if (idxCol < 0) {
                ok = false;
                break;
            }
            usadas.add(idxCol);
            encontrados.push(idxCol);
        }

        if (ok) {
            filaHeaderIdx = r;
            colFecha = idxFecha;
            colsCanales = encontrados;
            break;
        }
    }

    if (filaHeaderIdx === -1) {
        if (config.familia === "metcom") {
            throw new Error("El archivo no coincide con la estructura de METCOM (10 canales de energía, tensión y corriente).");
        }
        throw new Error(`El archivo no coincide con la estructura esperada de ${config.label}.`);
    }

    const extraidos = [];
    for (let i = filaHeaderIdx + 1; i < filasMatriz.length; i++) {
        const fila = filasMatriz[i];
        if (!Array.isArray(fila)) continue;

        const fechaInfo = prfParsearFechaNativo(fila[colFecha]);
        if (!fechaInfo) continue;

        const canalesVals = colsCanales.map(cIdx => prfNormalizarValorCanal(fila[cIdx]));
        extraidos.push({
            datetime: fechaInfo.texto,
            ts: fechaInfo.ts,
            canales: canalesVals,
            faltante: false,
            fueFaltante: false,
            rellenoDiferenteCero: false,
            editandoManual: false
        });
    }

    return extraidos;
}

function prfConstruirSecuenciaConHuecos(registrosBase, intervaloMin, cantCanales) {
    if (!registrosBase.length) return [];
    const pasoMs = intervaloMin * 60000;
    const resultado = [];

    for (let i = 0; i < registrosBase.length; i++) {
        const actual = registrosBase[i];
        if (i > 0) {
            const anteriorTs = resultado[resultado.length - 1].ts;
            const diff = actual.ts - anteriorTs;
            if (diff > pasoMs && diff % pasoMs === 0) {
                const cantidadHuecos = Math.round(diff / pasoMs) - 1;
                for (let h = 1; h <= cantidadHuecos; h++) {
                    const tsHueco = anteriorTs + h * pasoMs;
                    resultado.push({
                        datetime: prfFormatearDesdeTs(tsHueco),
                        ts: tsHueco,
                        canales: Array.from({ length: cantCanales }, () => ""),
                        faltante: true,
                        fueFaltante: true,
                        rellenoDiferenteCero: false,
                        editandoManual: false
                    });
                }
            }
        }
        resultado.push({
            ...actual,
            canales: [...actual.canales]
        });
    }

    return resultado;
}

function prfRenderizarCabeceraTabla() {
    const config = prfObtenerConfigActual();
    const tr = document.getElementById("prfCabeceraTabla");
    if (!tr) return;

    const canalHeaders = config.canales.map(c => `<th>${prfEscaparHtml(c)}</th>`).join("");
    tr.innerHTML = `
        <th>#</th>
        <th>NOINS</th>
        <th>DATETIME</th>
        <th>NOINTERVALS</th>
        <th>FLAG</th>
        <th>NUM_LOG</th>
        ${canalHeaders}
        <th>Estado</th>
        <th>Edición</th>
    `;
}

function prfSeleccionarHojaDatos(libro, config) {
    if (config.familia === "metcom" && libro.Sheets["Datos Perfil"]) {
        return { nombre: "Datos Perfil", hoja: libro.Sheets["Datos Perfil"] };
    }
    const primera = libro.SheetNames[0];
    return { nombre: primera, hoja: libro.Sheets[primera] };
}

function prfConfigurarLimitesCalendario() {
    const inputCal = document.getElementById("prfInputFechaFiltro");
    if (!inputCal) return;

    if (!prfFilas.length) {
        inputCal.removeAttribute("min");
        inputCal.removeAttribute("max");
        inputCal.value = "";
        prfFiltroFechaTexto = "";
        return;
    }

    inputCal.min = prfFormatearInputDate(prfFilas[0].ts);
    inputCal.max = prfFormatearInputDate(prfFilas[prfFilas.length - 1].ts);
}

async function prfProcesarArchivo(archivo) {
    if (!archivo) return;

    if (typeof XLSX === "undefined") {
        prfMostrarAviso("No se cargó la librería XLSX.");
        return;
    }

    const nombreLower = archivo.name.toLowerCase();
    if (!nombreLower.endsWith(".xlsx") && !nombreLower.endsWith(".xls")) {
        prfMostrarAviso("Selecciona un archivo de Excel válido (.xlsx o .xls).");
        return;
    }

    try {
        const config = prfObtenerConfigActual();
        prfRenderizarCabeceraTabla();

        const buffer = await archivo.arrayBuffer();
        const libro = XLSX.read(buffer, { type: "array", raw: false });
        if (!libro.SheetNames.length) {
            prfMostrarAviso("El archivo Excel no tiene hojas.");
            return;
        }

        const { nombre: nombreHoja, hoja } = prfSeleccionarHojaDatos(libro, config);
        const filasMatriz = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: "", raw: false });

        const base = prfParsearPorConfig(filasMatriz, config, libro);

        if (!base.length) {
            prfMostrarAviso("No se encontraron registros en el archivo.");
            return;
        }

        prfNombreArchivoOrigen = archivo.name;
        prfIntervaloActual = prfDetectarIntervalo(base);
        _prfIndiceCicloNoCero = 0;

        const medidorDetectado = prfExtraerNumeroMedidor(archivo.name, nombreHoja, libro);
        const inputNoins = document.getElementById("prfInputNoins");
        if (medidorDetectado) {
            prfNoinsActual = medidorDetectado;
            if (inputNoins) inputNoins.value = medidorDetectado;
        } else {
            prfNoinsActual = inputNoins ? inputNoins.value.replace(/\D+/g, "").trim() : "";
            if (inputNoins) inputNoins.value = prfNoinsActual;
        }

        const inputNombre = document.getElementById("prfInputNombreArchivo");
        if (!prfNombreArchivoPersonalizado) {
            prfNombreSalidaActual = prfNoinsActual || "reporte_prf";
            if (inputNombre) inputNombre.value = prfNombreSalidaActual;
        } else if (!prfNombreSalidaActual && prfNoinsActual) {
            prfNombreSalidaActual = prfNoinsActual;
            if (inputNombre) inputNombre.value = prfNombreSalidaActual;
        }

        prfFilas = prfConstruirSecuenciaConHuecos(base, prfIntervaloActual, config.canales.length);
        prfArchivoCargado = true;
        prfMarcaActiva = document.getElementById("prfTipoMedidor")?.value || prfMarcaActiva;

        prfConfigurarLimitesCalendario();
        prfActualizarVista();

        const faltantes = prfContarFaltantes();
        if (faltantes > 0) {
            prfMostrarAviso(`${config.label}: se detectaron ${faltantes} intervalo(s) faltante(s).`);
        } else {
            prfMostrarAviso(`${config.label} procesado: ${prfFilas.length} intervalos (${prfIntervaloActual} min).`);
        }
    } catch (err) {
        console.error(err);
        prfMostrarAviso(err.message || "Error al procesar el archivo Excel.");
    }
}

function prfObtenerNombreArchivoLimpio() {
    const base = String(prfNombreSalidaActual || prfNoinsActual || "reporte_prf")
        .replace(/\.csv$/i, "")
        .replace(/[\\/:*?"<>|]+/g, "_")
        .trim();
    return `${base || "reporte_prf"}.csv`;
}

function prfActualizarNoinsManual(valor) {
    const soloNumeros = String(valor ?? "").replace(/\D+/g, "");
    const inputNoins = document.getElementById("prfInputNoins");
    if (inputNoins && inputNoins.value !== soloNumeros) {
        inputNoins.value = soloNumeros;
    }

    prfNoinsActual = soloNumeros;
    if (!prfNombreArchivoPersonalizado) {
        prfNombreSalidaActual = prfNoinsActual || "reporte_prf";
        const inputNombre = document.getElementById("prfInputNombreArchivo");
        if (inputNombre) inputNombre.value = prfNoinsActual;
    }
    if (prfArchivoCargado) {
        prfActualizarAuditoria();
        prfRenderizarPreview();
    }
}

function prfActualizarNombreArchivo(valor) {
    const limpio = String(valor ?? "").replace(/\.csv$/i, "").trim();
    prfNombreSalidaActual = limpio;
    prfNombreArchivoPersonalizado = limpio !== "" && limpio !== prfNoinsActual;
    if (prfArchivoCargado) {
        prfActualizarAuditoria();
    }
}

function prfCambiarTipoMedidor() {
    const sel = document.getElementById("prfTipoMedidor");
    const nuevaMarca = sel ? sel.value : "landys_zmy";

    if (prfArchivoCargado && nuevaMarca !== prfMarcaActiva) {
        const marcaAnterior = prfMarcaActiva;
        const nombreNueva = PRF_CONFIG_MEDIDORES[nuevaMarca]?.label || nuevaMarca;

        if (sel) sel.value = marcaAnterior;

        prfAbrirModal({
            badge: "Cambio de marca",
            titulo: "Si cambias la marca se perderá lo que has hecho",
            mensaje: `Ya tienes un archivo cargado. Si cambias a ${nombreNueva}, se borrarán los datos y rellenos actuales para cargar el nuevo tipo de medidor. ¿Deseas continuar?`,
            onAceptar: () => {
                if (sel) sel.value = nuevaMarca;
                prfMarcaActiva = nuevaMarca;
                prfEjecutarLimpiarTodo();
            },
            onCancelar: () => {
                if (sel) sel.value = marcaAnterior;
            }
        });
        return;
    }

    prfMarcaActiva = nuevaMarca;
    prfRenderizarCabeceraTabla();
    prfRenderizarPreview();
}

function prfCambiarFiltroEstado(estado) {
    prfFiltroEstado = estado || "todos";
    document.querySelectorAll(".prf-chip-btn[data-filtro]").forEach(btn => {
        btn.classList.toggle("is-active", btn.dataset.filtro === prfFiltroEstado);
    });
    prfRenderizarPreview();
}

function prfCambiarFechaFiltro(valorIso) {
    if (!valorIso) {
        prfFiltroFechaTexto = "";
        prfRenderizarPreview();
        return;
    }
    const partes = String(valorIso).split("-");
    if (partes.length === 3) {
        const [yyyy, mm, dd] = partes;
        prfFiltroFechaTexto = `${dd}/${mm}/${yyyy}`;
    } else {
        prfFiltroFechaTexto = "";
    }
    prfRenderizarPreview();
}

function prfResetearFiltrosTabla() {
    prfFiltroEstado = "todos";
    prfFiltroFechaTexto = "";

    const inputFecha = document.getElementById("prfInputFechaFiltro");
    if (inputFecha) inputFecha.value = "";

    document.querySelectorAll(".prf-chip-btn[data-filtro]").forEach(btn => {
        btn.classList.toggle("is-active", btn.dataset.filtro === "todos");
    });
    prfRenderizarPreview();
}

function prfActualizarContadoresFiltro() {
    const total = prfFilas.length;
    const faltantes = prfFilas.filter(f => f.faltante).length;
    const rellenados = prfFilas.filter(f => !f.faltante && f.fueFaltante).length;
    const noCero = prfFilas.filter(f => !f.faltante && f.fueFaltante && f.rellenoDiferenteCero).length;

    const elTodos = document.getElementById("prfCountTodos");
    const elFalt = document.getElementById("prfCountFaltantes");
    const elRell = document.getElementById("prfCountRellenados");
    const elNoCero = document.getElementById("prfCountNoCero");

    if (elTodos) elTodos.textContent = String(total);
    if (elFalt) elFalt.textContent = String(faltantes);
    if (elRell) elRell.textContent = String(rellenados);
    if (elNoCero) elNoCero.textContent = String(noCero);
}

function prfFilaCumpleFiltros(fila) {
    if (prfFiltroEstado === "faltantes" && !fila.faltante) return false;
    if (prfFiltroEstado === "rellenados" && (fila.faltante || !fila.fueFaltante)) return false;
    if (prfFiltroEstado === "no_cero" && (fila.faltante || !fila.fueFaltante || !fila.rellenoDiferenteCero)) return false;

    if (prfFiltroFechaTexto && !fila.datetime.startsWith(prfFiltroFechaTexto)) {
        return false;
    }

    return true;
}

function prfContarFaltantes() {
    return prfFilas.filter(f => f.faltante).length;
}

function prfContarRellenosNoCero() {
    return prfFilas.filter(f => f.fueFaltante && !f.faltante && f.rellenoDiferenteCero).length;
}

function prfSolicitarRellenarAutomaticoConCero() {
    const faltantes = prfContarFaltantes();
    if (!prfFilas.length || faltantes === 0) return;

    prfAbrirModal({
        badge: "Relleno automático",
        titulo: "Confirmar relleno automático con 0",
        mensaje: `¿Deseas rellenar automáticamente ${faltantes} ${faltantes === 1 ? "intervalo faltante" : "intervalos faltantes"} con 0 en todos los canales?`,
        onAceptar: () => prfRellenarAutomaticoConCero()
    });
}

function prfRellenarAutomaticoConCero() {
    if (!prfFilas.length) return;
    let rellenados = 0;
    prfFilas = prfFilas.map(f => {
        if (f.faltante) {
            rellenados++;
            return {
                ...f,
                canales: f.canales.map(() => "0"),
                faltante: false,
                fueFaltante: true,
                rellenoDiferenteCero: false,
                editandoManual: false
            };
        }
        return f;
    });

    prfActualizarVista();
    prfMostrarAviso(`Se rellenaron ${rellenados} intervalo(s) automáticamente con 0.`);
}

function prfAlternarEdicionManual(idx) {
    const fila = prfFilas[idx];
    if (!fila || !fila.fueFaltante) return;
    fila.editandoManual = !fila.editandoManual;
    prfRenderizarPreview();
}

function prfAplicarValoresManuales(idx, nuevosValores, tieneNoCero) {
    const fila = prfFilas[idx];
    if (!fila) return;

    fila.canales = nuevosValores.map(v => prfNormalizarValorCanal(v));
    fila.faltante = false;
    fila.fueFaltante = true;
    fila.rellenoDiferenteCero = Boolean(tieneNoCero);
    fila.editandoManual = false;

    prfActualizarVista();
    prfMostrarAviso(`Intervalo ${fila.datetime} guardado.`);
}

function prfGuardarEdicionManual(idx) {
    const fila = prfFilas[idx];
    if (!fila || !fila.fueFaltante) return;

    const rawVals = fila.canales.map((_, cIdx) => {
        const el = document.getElementById(`prf-m-${idx}-${cIdx}`);
        return el ? el.value : "0";
    });

    const noCeros = rawVals
        .map(v => String(v).replace(/[\u00a0\u202f]/g, " ").trim())
        .filter(v => !prfEsCero(v));

    if (noCeros.length > 0) {
        prfAbrirModal({
            badge: "Valor distinto de 0",
            titulo: "Confirmar valor manual distinto de 0",
            mensaje: `Vas a guardar valores distintos de 0 (${noCeros.join(", ")}) para el intervalo ${fila.datetime}. ¿Deseas continuar?`,
            onAceptar: () => prfAplicarValoresManuales(idx, rawVals, true)
        });
        return;
    }

    prfAplicarValoresManuales(idx, rawVals, false);
}

function prfIrAPrimerFaltante() {
    if (prfFiltroEstado !== "todos" && prfFiltroEstado !== "faltantes") {
        prfCambiarFiltroEstado("faltantes");
    }
    const filaFaltante = document.querySelector("#prfTablaPreview tbody tr.prf-fila-faltante");
    if (filaFaltante) {
        filaFaltante.scrollIntoView({ behavior: "smooth", block: "center" });
    } else {
        prfMostrarAviso("No hay intervalos faltantes resaltados.");
    }
}

function prfIrARellenoNoCero() {
    if (prfFiltroEstado !== "todos" && prfFiltroEstado !== "no_cero") {
        prfCambiarFiltroEstado("no_cero");
    }
    const filasNoCero = Array.from(document.querySelectorAll("#prfTablaPreview tbody tr.prf-fila-rellenada-no-cero"));
    if (!filasNoCero.length) {
        prfMostrarAviso("No hay intervalos rellenados con valor distinto de 0.");
        return;
    }
    const target = filasNoCero[_prfIndiceCicloNoCero % filasNoCero.length];
    _prfIndiceCicloNoCero++;
    target.scrollIntoView({ behavior: "smooth", block: "center" });
}

function prfActualizarAuditoria() {
    const panel = document.getElementById("prfPanelResumen");
    const badge = document.getElementById("prfEstadoBadge");
    const alertaFaltantes = document.getElementById("prfAlertaFaltantes");
    const textoFaltantes = document.getElementById("prfTextoFaltantes");
    const alertaNoCero = document.getElementById("prfAlertaNoCero");
    const textoNoCero = document.getElementById("prfTextoNoCero");

    if (panel) panel.hidden = prfModoActual !== "excel" || !prfArchivoCargado;
    if (badge && prfArchivoCargado) {
        badge.textContent = prfNombreArchivoOrigen;
        badge.classList.add("pill-alert");
    }

    const faltantes = prfContarFaltantes();
    const cantNoCero = prfContarRellenosNoCero();
    const salida = prfObtenerNombreArchivoLimpio();

    document.getElementById("prfStatArchivo").textContent = `Archivo: ${salida}`;
    document.getElementById("prfStatFilas").textContent = `Registros: ${prfFilas.length}`;
    document.getElementById("prfStatIntervalo").textContent = `Intervalo: ${prfIntervaloActual} min (auto)`;
    document.getElementById("prfStatFaltantes").textContent = `Faltantes: ${faltantes}`;

    if (prfFilas.length > 0) {
        const inicio = prfFilas[0].datetime;
        const fin = prfFilas[prfFilas.length - 1].datetime;
        document.getElementById("prfStatRango").textContent = `Rango: ${inicio} → ${fin}`;
    }

    if (alertaFaltantes && textoFaltantes) {
        if (faltantes > 0) {
            alertaFaltantes.hidden = false;
            textoFaltantes.textContent = `Atención: faltan ${faltantes} ${faltantes === 1 ? "intervalo" : "intervalos"} en el archivo.`;
        } else {
            textoFaltantes.textContent = "";
            alertaFaltantes.hidden = true;
        }
    }

    if (alertaNoCero && textoNoCero) {
        if (cantNoCero > 0) {
            alertaNoCero.hidden = false;
            textoNoCero.textContent = `RELLENASTE ${cantNoCero} INTERVALOS DIFERENTE A 0`;
        } else {
            textoNoCero.textContent = "";
            alertaNoCero.hidden = true;
        }
    }
}

function prfRenderizarPreview() {
    const config = prfObtenerConfigActual();
    const totalCols = 8 + config.canales.length;
    const tbody = document.querySelector("#prfTablaPreview tbody");
    const badge = document.getElementById("prfContadorPreview");
    if (!tbody) return;

    prfActualizarContadoresFiltro();

    if (!prfFilas.length) {
        if (badge) badge.textContent = "0 filas";
        tbody.innerHTML = `<tr><td colspan="${totalCols}" class="empty-msg">Carga un archivo Excel del nativo para ver la vista previa.</td></tr>`;
        return;
    }

    const filasRender = [];
    for (let i = 0; i < prfFilas.length; i++) {
        const f = prfFilas[i];
        if (!prfFilaCumpleFiltros(f)) continue;

        let claseTr = "";
        if (f.faltante) {
            claseTr = "prf-fila-faltante";
        } else if (f.fueFaltante && f.rellenoDiferenteCero) {
            claseTr = "prf-fila-rellenada-no-cero";
        }

        let estadoHtml = `<span class="badge badge-aldia">OK</span>`;
        if (f.faltante) {
            estadoHtml = `<span class="badge badge-critico">Faltante</span>`;
        } else if (f.fueFaltante) {
            estadoHtml = `<span class="badge badge-2dias">Rellenado</span>`;
        }

        let accionHtml = `<span class="prf-bloqueado-txt">Bloqueado</span>`;
        if (f.fueFaltante && f.editandoManual) {
            accionHtml = `<button class="btn btn-success btn-sm" type="button" onclick="prfGuardarEdicionManual(${i})">Guardar</button>`;
        } else if (f.fueFaltante) {
            accionHtml = `<button class="btn btn-outline btn-sm" type="button" onclick="prfAlternarEdicionManual(${i})">${f.faltante ? "Rellenar manual" : "Editar"}</button>`;
        }

        const editando = f.fueFaltante && f.editandoManual;
        const canalesAlineados = config.canales.map((_, cIdx) => f.canales[cIdx] ?? "");
        const celdasCanalesHtml = canalesAlineados.map((val, cIdx) => {
            if (editando) {
                return `<td><input id="prf-m-${i}-${cIdx}" class="prf-input-celda" type="text" value="${prfEscaparAttr(val || "0")}"></td>`;
            }
            return `<td>${prfEscaparHtml(val)}</td>`;
        }).join("");

        filasRender.push(`
            <tr class="${claseTr}">
                <td><strong>${i + 1}</strong></td>
                <td>${prfEscaparHtml(prfNoinsActual)}</td>
                <td>${prfEscaparHtml(f.datetime)}</td>
                <td>${prfIntervaloActual}</td>
                <td>0</td>
                <td>1</td>
                ${celdasCanalesHtml}
                <td>${estadoHtml}</td>
                <td>${accionHtml}</td>
            </tr>
        `);
    }

    if (badge) {
        badge.textContent = filasRender.length === prfFilas.length
            ? `${prfFilas.length} filas`
            : `${filasRender.length} de ${prfFilas.length} filas`;
    }

    if (!filasRender.length) {
        tbody.innerHTML = `<tr><td colspan="${totalCols}" class="empty-msg">No hay filas que coincidan con el filtro actual.</td></tr>`;
        return;
    }

    tbody.innerHTML = filasRender.join("");
}

function prfActualizarVista() {
    prfActualizarAuditoria();
    prfRenderizarPreview();
}

function prfConstruirTextoCsv() {
    const config = prfObtenerConfigActual();
    const encabezado = `NOINS;DATETIME;NOINTERVALS;FLAG;NUM_LOG;${config.canales.join(";")}`;
    const lineas = prfFilas.map(f => {
        const valsCanales = config.canales.map((_, cIdx) => {
            const raw = f.canales[cIdx];
            return f.faltante ? "" : prfNormalizarValorCanal(raw);
        });
        return [
            prfNoinsActual,
            f.datetime,
            String(prfIntervaloActual),
            "0",
            "1",
            ...valsCanales
        ].join(";");
    });

    return [encabezado, ...lineas].join("\r\n") + "\r\n";
}

function prfSolicitarDescargaCsv() {
    if (!prfFilas.length) {
        prfMostrarAviso("Primero carga un archivo Excel.");
        return;
    }

    const faltantes = prfContarFaltantes();
    if (faltantes > 0) {
        prfAbrirModal({
            badge: "Intervalos faltantes",
            titulo: "Seguro que Quiere Descargar el Archivo con Intervalos Faltantes",
            mensaje: `El archivo tiene ${faltantes} ${faltantes === 1 ? "intervalo faltante" : "intervalos faltantes"} sin rellenar.`,
            onAceptar: () => prfEjecutarDescargaCsv()
        });
        return;
    }

    prfEjecutarDescargaCsv();
}

function prfEjecutarDescargaCsv() {
    const nombreFinal = prfObtenerNombreArchivoLimpio();
    const contenido = prfConstruirTextoCsv();
    const blob = new Blob([contenido], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);

    const a = document.createElement("a");
    a.href = url;
    a.download = nombreFinal;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    prfMostrarAviso(`Descargado ${nombreFinal} (${prfFilas.length} filas).`);
}

function prfLimpiarTodo() {
    if (!prfArchivoCargado && prfFilas.length === 0 && !prfNoinsActual && !prfNombreSalidaActual) {
        prfMostrarAviso("No hay datos cargados para limpiar.");
        return;
    }

    prfAbrirModal({
        badge: "Limpiar todo",
        titulo: "Confirmar limpieza",
        mensaje: "¿Seguro que quieres limpiar todos los datos cargados y reiniciar el generador PRF?",
        onAceptar: () => prfEjecutarLimpiarTodo()
    });
}

function prfEjecutarLimpiarTodo() {
    prfFilas = [];
    prfNoinsActual = "";
    prfNombreSalidaActual = "";
    prfNombreArchivoPersonalizado = false;
    prfNombreArchivoOrigen = "";
    prfIntervaloActual = 15;
    prfArchivoCargado = false;
    _prfIndiceCicloNoCero = 0;

    prfResetearFiltrosTabla();
    prfConfigurarLimitesCalendario();

    const inputNoins = document.getElementById("prfInputNoins");
    if (inputNoins) inputNoins.value = "";

    const inputNombre = document.getElementById("prfInputNombreArchivo");
    if (inputNombre) inputNombre.value = "";

    const inputArchivo = document.getElementById("prfInputArchivo");
    if (inputArchivo) inputArchivo.value = "";

    const panel = document.getElementById("prfPanelResumen");
    if (panel) panel.hidden = true;

    const alertaNoCero = document.getElementById("prfAlertaNoCero");
    if (alertaNoCero) alertaNoCero.hidden = true;

    const badge = document.getElementById("prfEstadoBadge");
    if (badge) {
        badge.textContent = "Sin archivo cargado";
        badge.classList.remove("pill-alert");
    }

    prfRenderizarCabeceraTabla();
    prfActualizarContadoresFiltro();
    prfRenderizarPreview();
    prfMostrarAviso("Todo limpio.");
}

function prfEscaparHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function prfEscaparAttr(str) {
    return String(str ?? "").replace(/"/g, "&quot;");
}