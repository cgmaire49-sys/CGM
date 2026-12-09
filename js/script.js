const NRP_STORAGE_REPORTE = "aire_para_reportar_v6";
const NRP_STORAGE_ULTIMA_TABLA = "aire_ultima_tabla_v6";
const NRP_STORAGE_TEXTO_RAW = "aire_texto_raw_v6";
const NRP_STORAGE_DIRECCIONES = "aire_direcciones_frt_v1";

const NRP_ANOMALIAS_VALIDAS = [
    "",
    "IP/PUERTO NO RESPONDEN",
    "PUERTO NO RESPONDE",
    "PUERTO BLOQUEADO",
    "MEDIDOR NO RESPONDE"
];

let nrpReporteMap = new Map();
let nrpDireccionesPorFrt = new Map();
let nrpUltimasFilasCalculadas = [];
let nrpFiltrosActivos = new Set(["todos"]);
let nrpOrdenActual = { campo: null, direccion: "asc" };
let _nrpAccionConfirmacionPendiente = null;

window.addEventListener("DOMContentLoaded", () => {
    nrpCargarEstadoGuardado();
    nrpActualizarIndicadoresOrden();
    nrpInicializarDropZoneDirecciones();
    nrpSincronizarSelectAnomalias();
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const modal = document.getElementById("modalConfirmacion");
        if (modal && !modal.hidden) {
            nrpCerrarModalConfirmacion();
        }
    }
});

function nrpNormalizarId(id) {
    return String(id ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
}

function nrpNormalizarPrincipalRespaldo(valor) {
    const v = String(valor ?? "").replace(/[\u00a0\u202f]/g, " ").trim().toUpperCase();
    if (v === "1" || v === "TRUE" || v === "RESPALDO" || v === "BACKUP") {
        return "RESPALDO";
    }
    return "PRINCIPAL";
}

function nrpNormalizarAnomalia(anomalia) {
    const limpia = String(anomalia ?? "").replace(/[\u00a0\u202f]/g, " ").trim().toUpperCase();
    if (!limpia) return "";

    if (limpia === "IP Y PUERTO NO RESPONDEN" || limpia === "IP/PUERTO NO RESPONDEN") {
        return "IP/PUERTO NO RESPONDEN";
    }
    if (limpia === "PUERTO NO RESPONDE") {
        return "PUERTO NO RESPONDE";
    }
    if (limpia === "PUERTO BLOQUEADO") {
        return "PUERTO BLOQUEADO";
    }
    if (limpia === "MEDIDOR NO RESPONDE") {
        return "MEDIDOR NO RESPONDE";
    }

    // "IP no responde" fue quitada
    return "";
}

function nrpSincronizarSelectAnomalias() {
    const sel = document.getElementById("filtroTipoAnomalia");
    if (!sel) return;
    const valorActual = sel.value;
    sel.innerHTML = `
        <option value="">Tipo de anomalía (Todas)</option>
        <option value="IP/PUERTO NO RESPONDEN">IP/PUERTO NO RESPONDEN</option>
        <option value="PUERTO NO RESPONDE">PUERTO NO RESPONDE</option>
        <option value="PUERTO BLOQUEADO">PUERTO BLOQUEADO</option>
        <option value="MEDIDOR NO RESPONDE">MEDIDOR NO RESPONDE</option>
    `;
    sel.value = NRP_ANOMALIAS_VALIDAS.includes(valorActual) ? valorActual : "";
}

/**
 * Extrae y normaliza el código Frt (ej. "Frt07239", "FRT 7239" -> "frt07239").
 * Nunca usa números de medidor ni otros identificadores.
 */
function nrpExtraerFrt(valor) {
    if (!valor) return "";
    const texto = String(valor).replace(/[\u00a0\u202f]/g, " ");
    const match = texto.match(/\bfrt[-_\s]*0*(\d+)\b/i);
    if (!match) return "";
    return `frt${match[1].padStart(5, "0")}`;
}

function nrpMostrarAviso(mensaje) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = mensaje;
    toast.classList.add("show");
    clearTimeout(window._nrpToastTimer);
    window._nrpToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

function nrpSolicitarConfirmacion({ titulo, mensaje, textoConfirmar = "Confirmar", onConfirm }) {
    const modal = document.getElementById("modalConfirmacion");
    const elTitulo = document.getElementById("modalTitulo");
    const elMensaje = document.getElementById("modalMensaje");
    const btnConfirmar = document.getElementById("btnConfirmarModal");
    const btnCancelar = document.getElementById("btnCancelarModal");

    if (!modal || !elTitulo || !elMensaje || !btnConfirmar || !btnCancelar) {
        if (window.confirm(mensaje) && typeof onConfirm === "function") {
            onConfirm();
        }
        return;
    }

    _nrpAccionConfirmacionPendiente = onConfirm;
    elTitulo.textContent = titulo || "Confirmar acción";
    elMensaje.textContent = mensaje || "¿Deseas continuar?";
    btnConfirmar.textContent = textoConfirmar;

    btnConfirmar.onclick = () => {
        const fn = _nrpAccionConfirmacionPendiente;
        nrpCerrarModalConfirmacion();
        if (typeof fn === "function") fn();
    };

    btnCancelar.onclick = () => {
        nrpCerrarModalConfirmacion();
    };

    modal.onclick = (e) => {
        if (e.target === modal) {
            nrpCerrarModalConfirmacion();
        }
    };

    modal.hidden = false;
    requestAnimationFrame(() => {
        modal.classList.add("show");
    });
    btnConfirmar.focus();
}

function nrpCerrarModalConfirmacion() {
    const modal = document.getElementById("modalConfirmacion");
    if (!modal) return;
    modal.classList.remove("show");
    _nrpAccionConfirmacionPendiente = null;
    setTimeout(() => {
        if (!modal.classList.contains("show")) {
            modal.hidden = true;
        }
    }, 180);
}

function nrpClasePorAnomalia(anomalia) {
    switch (nrpNormalizarAnomalia(anomalia)) {
        case "IP/PUERTO NO RESPONDEN":
            return "anom-ip-puerto";
        case "PUERTO NO RESPONDE":
            return "anom-puerto";
        case "PUERTO BLOQUEADO":
            return "anom-puerto-bloqueado";
        case "MEDIDOR NO RESPONDE":
            return "anom-medidor";
        default:
            return "";
    }
}

function nrpClaseFilaPorAnomalia(anomalia) {
    const base = nrpClasePorAnomalia(anomalia);
    return base ? `fila-${base}` : "";
}

/* --- PANEL COMPACTO DE DIRECCIONES (OCULTO POR DEFECTO) Y LECTURA EXCEL HOJA CONSOLIDADO --- */

function nrpAlternarPanelDirecciones(forzarEstado = null) {
    const panel = document.getElementById("panelDirecciones");
    if (!panel) return;

    const debeMostrar = typeof forzarEstado === "boolean" ? forzarEstado : panel.hidden;
    panel.hidden = !debeMostrar;
}

function nrpAbrirSelectorExcelDirecciones() {
    const input = document.getElementById("inputExcelDirecciones");
    if (!input) {
        nrpMostrarAviso("No se encontró el selector de archivo Excel.");
        return;
    }
    input.value = "";
    input.click();
}

function nrpInicializarDropZoneDirecciones() {
    const zone = document.getElementById("dropZoneDirecciones");
    if (!zone) return;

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
            nrpProcesarArchivoExcelDirecciones(archivo);
        }
    });

    zone.addEventListener("click", (e) => {
        e.preventDefault();
        nrpAbrirSelectorExcelDirecciones();
    });
}

function nrpManejarArchivoExcel(inputEl) {
    const archivo = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (archivo) {
        nrpProcesarArchivoExcelDirecciones(archivo);
    }
}

function nrpActualizarContadorDirecciones() {
    const badge = document.getElementById("contadorDirecciones");
    if (!badge) return;
    const total = nrpDireccionesPorFrt.size;
    badge.textContent = `${total} ${total === 1 ? "dirección" : "direcciones"}`;
}

function nrpGuardarDirecciones() {
    localStorage.setItem(NRP_STORAGE_DIRECCIONES, JSON.stringify(Array.from(nrpDireccionesPorFrt.entries())));
    nrpActualizarContadorDirecciones();
}

/**
 * Busca la dirección únicamente por código Frt (revisando código/Account No y descripción).
 * Nunca busca por número de medidor.
 */
function nrpBuscarDireccionPorFrt(codigo, descripcion = "") {
    const frtCodigo = nrpExtraerFrt(codigo);
    if (frtCodigo && nrpDireccionesPorFrt.has(frtCodigo)) {
        return nrpDireccionesPorFrt.get(frtCodigo);
    }

    const frtDesc = nrpExtraerFrt(descripcion);
    if (frtDesc && nrpDireccionesPorFrt.has(frtDesc)) {
        return nrpDireccionesPorFrt.get(frtDesc);
    }

    return "";
}

async function nrpProcesarArchivoExcelDirecciones(archivo) {
    if (!archivo) return;

    if (typeof XLSX === "undefined") {
        nrpMostrarAviso("No se cargó la librería XLSX para leer archivos Excel.");
        return;
    }

    const nombreLower = String(archivo.name || "").toLowerCase();
    if (!nombreLower.endsWith(".xlsx") && !nombreLower.endsWith(".xls")) {
        nrpMostrarAviso("Selecciona un archivo de Excel válido (.xlsx o .xls).");
        return;
    }

    try {
        const buffer = await archivo.arrayBuffer();
        const libro = XLSX.read(buffer, { type: "array" });

        const nombreHojaConsolidado = libro.SheetNames.find(
            nombre => String(nombre).replace(/[\u00a0\u202f]/g, " ").trim().toLowerCase() === "consolidado"
        );

        if (!nombreHojaConsolidado) {
            nrpMostrarAviso("No se encontró la hoja 'CONSOLIDADO' en el Excel.");
            return;
        }

        const hoja = libro.Sheets[nombreHojaConsolidado];
        const filas = XLSX.utils.sheet_to_json(hoja, { header: 1, defval: "" });

        if (!Array.isArray(filas) || filas.length === 0) {
            nrpMostrarAviso("La hoja CONSOLIDADO está vacía.");
            return;
        }

        let idxDireccion = 6;
        let inicioDatos = 0;

        for (let r = 0; r < Math.min(filas.length, 20); r++) {
            const filaNorm = filas[r].map(c =>
                String(c ?? "").replace(/[\u00a0\u202f]/g, " ").trim().toLowerCase()
            );
            const tieneDir = filaNorm.some(c => ["dirección", "direccion", "address"].includes(c));

            if (tieneDir) {
                filaNorm.forEach((h, colIdx) => {
                    if (["dirección", "direccion", "address"].includes(h)) {
                        idxDireccion = colIdx;
                    }
                });
                inicioDatos = r + 1;
                break;
            }
        }

        let nuevasOActualizadas = 0;

        for (let i = inicioDatos; i < filas.length; i++) {
            const fila = filas[i];
            if (!Array.isArray(fila)) continue;

            const frtClave = nrpExtraerFrt(fila.join(" "));
            const dir = nrpNormalizarId(fila[idxDireccion]);

            if (!frtClave || !dir) continue;

            const anterior = nrpDireccionesPorFrt.get(frtClave);
            if (anterior !== dir) {
                nrpDireccionesPorFrt.set(frtClave, dir);
                nuevasOActualizadas++;
            }
        }

        if (nrpDireccionesPorFrt.size === 0) {
            nrpMostrarAviso("No se encontraron códigos Frt con dirección en CONSOLIDADO.");
            return;
        }

        nrpGuardarDirecciones();

        let aplicadas = 0;
        for (const [key, item] of nrpReporteMap.entries()) {
            const dir = nrpBuscarDireccionPorFrt(item.codigo, item.nombre);
            if (dir) {
                item.direccion = dir;
                nrpReporteMap.set(key, item);
                aplicadas++;
            }
        }
        nrpGuardarParaReportar();
        nrpRenderizarParaReportar();

        nrpMostrarAviso(
            `CONSOLIDADO procesado: ${nrpDireccionesPorFrt.size} direcciones por Frt guardadas (${nuevasOActualizadas} nuevas/actualizadas, ${aplicadas} en reporte).`
        );
    } catch (err) {
        console.error("Error procesando Excel:", err);
        nrpMostrarAviso("Ocurrió un error al leer el archivo de Excel.");
    } finally {
        const input = document.getElementById("inputExcelDirecciones");
        if (input) input.value = "";
    }
}

function nrpLimpiarDirecciones() {
    if (nrpDireccionesPorFrt.size === 0) {
        nrpMostrarAviso("El padrón de direcciones ya está vacío.");
        return;
    }

    nrpSolicitarConfirmacion({
        titulo: "Borrar padrón de direcciones",
        mensaje: `¿Deseas eliminar las ${nrpDireccionesPorFrt.size} direcciones guardadas por Frt?`,
        textoConfirmar: "Sí, borrar",
        onConfirm: () => {
            nrpDireccionesPorFrt.clear();
            localStorage.removeItem(NRP_STORAGE_DIRECCIONES);
            nrpActualizarContadorDirecciones();
            for (const [key, item] of nrpReporteMap.entries()) {
                item.direccion = "";
                nrpReporteMap.set(key, item);
            }
            nrpGuardarParaReportar();
            nrpRenderizarParaReportar();
            nrpMostrarAviso("Padrón de direcciones borrado.");
        }
    });
}

/* --- ESTADO Y PROCESAMIENTO PRINCIPAL NRP --- */

function nrpCargarEstadoGuardado() {
    try {
        const guardadasDir = JSON.parse(localStorage.getItem(NRP_STORAGE_DIRECCIONES) || "[]");
        if (Array.isArray(guardadasDir)) {
            nrpDireccionesPorFrt = new Map(
                guardadasDir
                    .filter(par => Array.isArray(par) && par.length >= 2 && par[0])
                    .map(par => [nrpExtraerFrt(par[0]) || nrpNormalizarId(par[0]).toLowerCase(), nrpNormalizarId(par[1])])
                    .filter(([k, v]) => Boolean(k && v))
            );
        }
        nrpActualizarContadorDirecciones();

        const textoGuardado = localStorage.getItem(NRP_STORAGE_TEXTO_RAW);
        const txtEntrada = document.getElementById("txtEntrada");
        if (textoGuardado && txtEntrada && !txtEntrada.value.trim()) {
            txtEntrada.value = textoGuardado;
        }

        const guardados = JSON.parse(localStorage.getItem(NRP_STORAGE_REPORTE) || "[]");
        nrpReporteMap = new Map(
            guardados
                .filter(item => item && nrpNormalizarId(item.medidor))
                .map(item => {
                    const med = nrpNormalizarId(item.medidor);
                    const cod = item.codigo || "";
                    const nom = item.nombre || "";
                    return [
                        med,
                        {
                            ...item,
                            medidor: med,
                            principalRespaldo: nrpNormalizarPrincipalRespaldo(item.principalRespaldo),
                            anomalia: nrpNormalizarAnomalia(item.anomalia),
                            direccion: nrpBuscarDireccionPorFrt(cod, nom) || item.direccion || ""
                        }
                    ];
                })
        );

        const ultimaTabla = JSON.parse(localStorage.getItem(NRP_STORAGE_ULTIMA_TABLA) || "[]");
        if (Array.isArray(ultimaTabla) && ultimaTabla.length > 0) {
            nrpUltimasFilasCalculadas = ultimaTabla.map((f, i) => ({
                ...f,
                deviceId: nrpNormalizarId(f.deviceId),
                accountNo: f.accountNo || "",
                ip: f.ip || "",
                phone: f.phone || "",
                principalRespaldo: nrpNormalizarPrincipalRespaldo(f.principalRespaldo),
                anomalia: nrpNormalizarAnomalia(f.anomalia),
                _idxOriginal: f._idxOriginal ?? i + 1
            }));
            nrpAplicarFiltrosYOrden();
            nrpActualizarContadorFilas(nrpUltimasFilasCalculadas);
        }
    } catch (err) {
        console.error("Error cargando estado NRP:", err);
    }
    nrpRenderizarParaReportar();
}

function nrpGuardarParaReportar() {
    localStorage.setItem(NRP_STORAGE_REPORTE, JSON.stringify(Array.from(nrpReporteMap.values())));
}

function nrpActualizarContadorFilas(filas) {
    const el = document.getElementById("contadorFilas");
    if (!el) return;
    const alDia = filas.filter(f => f.alDia).length;
    el.textContent = `${filas.length} filas (${alDia} al día)`;
}

function nrpReconstruirFilasDesdeTexto(raw) {
    const lineas = raw.split(/\r?\n/);
    const filasReconstruidas = [];
    let filaActual = "";

    for (const linea of lineas) {
        const limpia = linea.replace(/[\u00a0\u202f]/g, " ").trim();
        if (!limpia) continue;

        const primerToken = limpia.split("\t")[0].trim();
        const esInicioFila = /^\d{3,}$/.test(primerToken) || /^device\s*id$/i.test(primerToken);

        if (esInicioFila) {
            if (filaActual) {
                filasReconstruidas.push(filaActual);
            }
            filaActual = linea.replace(/[\u00a0\u202f]/g, " ");
        } else if (filaActual) {
            filaActual += " " + limpia;
        }
    }

    if (filaActual) {
        filasReconstruidas.push(filaActual);
    }

    return filasReconstruidas;
}

function nrpResolverIndicesColumnas(filasReconstruidas) {
    const defaults = {
        deviceId: 0,
        accountNo: 1,
        descripcion: 3,
        lastLoadProfile: 4,
        ipPhone: 5,
        ip: -1,
        phone: -1,
        deviceType: 6,
        state: 7,
        city: 8,
        isBackup: -1
    };

    for (const fila of filasReconstruidas) {
        const cols = fila.split("\t").map(c => c.replace(/[\u00a0\u202f]/g, " ").trim().toLowerCase());
        if (cols.some(c => c === "device id")) {
            const idx = { ...defaults };
            cols.forEach((h, i) => {
                if (h === "device id") idx.deviceId = i;
                else if (h.includes("account")) idx.accountNo = i;
                else if (h === "description" || h === "name") idx.descripcion = i;
                else if (h.includes("last load profile")) idx.lastLoadProfile = i;
                else if (h === "ip") idx.ip = i;
                else if (h === "phone") idx.phone = i;
                else if (h.includes("phone") && h.includes("ip")) idx.ipPhone = i;
                else if (h.includes("device type")) idx.deviceType = i;
                else if (h === "state") idx.state = i;
                else if (h === "city") idx.city = i;
                else if (h.includes("backup")) idx.isBackup = i;
            });
            return idx;
        }
    }
    return defaults;
}

function nrpInterpretarBackup(cols, idx) {
    let rawBackup = "";
    if (idx.isBackup >= 0 && cols[idx.isBackup] !== undefined) {
        rawBackup = cols[idx.isBackup].trim().toLowerCase();
    } else {
        for (let i = 8; i < cols.length; i++) {
            const v = cols[i].trim().toLowerCase();
            if (v === "0" || v === "1") {
                rawBackup = v;
                break;
            }
        }
    }

    return nrpNormalizarPrincipalRespaldo(rawBackup);
}

function nrpExtraerIpYPhone(cols, idx) {
    let ip = "";
    let phone = "";

    if (idx.ip >= 0 && cols[idx.ip]) {
        ip = cols[idx.ip].trim();
    }
    if (idx.phone >= 0 && cols[idx.phone]) {
        phone = cols[idx.phone].trim();
    }

    const valorIpPhone = cols[idx.ipPhone] ? cols[idx.ipPhone].trim() : "";
    if (valorIpPhone) {
        if (valorIpPhone.includes(",")) {
            const [parteIp, partePhone] = valorIpPhone.split(",");
            ip = ip || (parteIp || "").trim();
            phone = phone || (partePhone || "").trim();
        } else {
            const partes = valorIpPhone.split(/[;/|]+|\s+/).map(p => p.trim()).filter(Boolean);
            for (const p of partes) {
                if (/^\d{1,3}(\.\d{1,3}){3}(:\d+)?$/.test(p)) {
                    ip = ip || p;
                } else if (/^\+?\d{5,}$/.test(p)) {
                    phone = phone || p;
                } else if (!ip) {
                    ip = p;
                } else if (!phone) {
                    phone = p;
                }
            }
        }
    }

    return { ip, phone };
}

function nrpParsearFechaColombiana(fechaStr) {
    if (!fechaStr) return null;

    const limpia = String(fechaStr)
        .replace(/[\u00a0\u202f]/g, " ")
        .replace(/\s+/g, " ")
        .trim();

    const matchFecha = limpia.match(/(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
    if (!matchFecha) return null;

    const dia = parseInt(matchFecha[1], 10);
    const mes = parseInt(matchFecha[2], 10) - 1;
    const anio = parseInt(matchFecha[3], 10);

    const resto = limpia.slice(matchFecha.index + matchFecha[0].length).trim();
    const matchHora = resto.match(/(\d{1,2}):(\d{2})(?::(\d{2}))?/);

    let hora = matchHora ? parseInt(matchHora[1], 10) : 0;
    const minuto = matchHora ? parseInt(matchHora[2], 10) : 0;
    const segundo = matchHora && matchHora[3] ? parseInt(matchHora[3], 10) : 0;

    const sinEspaciosPuntos = resto.toLowerCase().replace(/[\s.]+/g, "");
    const esPM = sinEspaciosPuntos.includes("pm");
    const esAM = sinEspaciosPuntos.includes("am");

    if (esPM && hora < 12) {
        hora += 12;
    } else if (esAM && hora === 12) {
        hora = 0;
    }

    const fecha = new Date(anio, mes, dia, hora, minuto, segundo);
    return isNaN(fecha.getTime()) ? null : fecha;
}

function nrpBuscarFechaEnFila(cols, idx) {
    const candidatos = [cols[idx.lastLoadProfile], cols[4], cols[5], cols[3], cols[6]];
    for (const cand of candidatos) {
        if (!cand) continue;
        const parsed = nrpParsearFechaColombiana(cand);
        if (parsed) {
            return { texto: cand.replace(/[\u00a0\u202f]/g, " ").trim(), fecha: parsed };
        }
    }
    return { texto: (cols[idx.lastLoadProfile] || "").trim() || "Sin fecha", fecha: null };
}

function nrpFormatearFechaCO(fecha) {
    const pad = n => String(n).padStart(2, "0");
    const dia = pad(fecha.getDate());
    const mes = pad(fecha.getMonth() + 1);
    const anio = fecha.getFullYear();

    const horas24 = fecha.getHours();
    const minutos = pad(fecha.getMinutes());
    const segundos = pad(fecha.getSeconds());
    const sufijo = horas24 >= 12 ? "p. m." : "a. m.";
    let horas12 = horas24 % 12;
    if (horas12 === 0) horas12 = 12;

    return `${dia}/${mes}/${anio} ${pad(horas12)}:${minutos}:${segundos} ${sufijo}`;
}

function nrpExtraerDesfase(descripcion) {
    if (!descripcion) return "Sin desfase";
    const texto = String(descripcion).replace(/[\u00a0\u202f]/g, " ");
    const match = texto.match(/\(?\s*DESFASE\s+([0-9]+\s*H(?:\s*[_-]?\s*[0-9]+\s*MIN)?|[0-9]+\s*MIN)\s*\)?/i);
    if (!match || !match[1]) return "Sin desfase";
    return match[1].replace(/\s+/g, " ").trim().toUpperCase();
}

function nrpAplicarDesfase(fechaObj, fechaOriginalStr, desfaseTexto) {
    const originalLimpio = fechaOriginalStr
        ? String(fechaOriginalStr).replace(/[\u00a0\u202f]/g, " ").trim()
        : "Sin fecha";

    if (!fechaObj) {
        return {
            original: originalLimpio || "Sin fecha",
            corregida: originalLimpio || "Sin fecha",
            fechaCorregidaObj: null
        };
    }

    const copia = new Date(fechaObj.getTime());

    if (desfaseTexto && desfaseTexto !== "Sin desfase") {
        const matchH = desfaseTexto.match(/(\d+)\s*H/i);
        const matchM = desfaseTexto.match(/(\d+)\s*MIN/i);

        const horas = matchH ? parseInt(matchH[1], 10) : 0;
        const minutos = matchM ? parseInt(matchM[1], 10) : 0;

        copia.setHours(copia.getHours() + horas);
        copia.setMinutes(copia.getMinutes() + minutos);
    }

    return {
        original: originalLimpio,
        corregida: nrpFormatearFechaCO(copia),
        fechaCorregidaObj: copia
    };
}

function nrpDescribirAntiguedad(fechaCorregidaStr) {
    const fechaEval = nrpParsearFechaColombiana(fechaCorregidaStr);
    if (!fechaEval) {
        return { texto: "No comunica", dias: 999999, claseFila: "fila-critico", claseBadge: "badge-critico", alDia: false };
    }

    const hoy = new Date();
    const inicioHoy = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate()).getTime();
    const inicioFecha = new Date(fechaEval.getFullYear(), fechaEval.getMonth(), fechaEval.getDate()).getTime();

    const dias = Math.floor((inicioHoy - inicioFecha) / (1000 * 60 * 60 * 24));

    if (dias <= 0) {
        return { texto: "Al día", dias: 0, claseFila: "fila-aldia", claseBadge: "badge-aldia", alDia: true };
    }
    if (dias === 1) {
        return { texto: "Ayer", dias: 1, claseFila: "fila-ayer", claseBadge: "badge-ayer", alDia: false };
    }
    if (dias === 2) {
        return { texto: "Hace 2 días", dias: 2, claseFila: "fila-2dias", claseBadge: "badge-2dias", alDia: false };
    }
    if (dias < 7) {
        return { texto: `Hace ${dias} días`, dias, claseFila: "fila-critico", claseBadge: "badge-critico", alDia: false };
    }
    if (dias < 30) {
        const sem = Math.floor(dias / 7);
        const rem = dias % 7;
        return {
            texto: rem > 0 ? `Hace ${sem} sem y ${rem} d` : `Hace ${sem} ${sem === 1 ? "semana" : "semanas"}`,
            dias,
            claseFila: "fila-critico",
            claseBadge: "badge-critico",
            alDia: false
        };
    }
    if (dias < 365) {
        const meses = Math.floor(dias / 30.4375);
        return {
            texto: `Hace ${meses} ${meses === 1 ? "mes" : "meses"}`,
            dias,
            claseFila: "fila-critico",
            claseBadge: "badge-critico",
            alDia: false
        };
    }

    const anios = Math.floor(dias / 365.25);
    const mesesRest = Math.floor((dias % 365.25) / 30.4375);
    return {
        texto: mesesRest > 0 ? `Hace ${anios}a ${mesesRest}m` : `Hace ${anios} ${anios === 1 ? "año" : "años"}`,
        dias,
        claseFila: "fila-critico",
        claseBadge: "badge-critico",
        alDia: false
    };
}

function nrpProcesarDatos() {
    const raw = document.getElementById("txtEntrada").value;
    if (!raw.trim()) {
        nrpMostrarAviso("Pega primero los datos del sistema.");
        return;
    }

    localStorage.setItem(NRP_STORAGE_TEXTO_RAW, raw);

    const lineas = nrpReconstruirFilasDesdeTexto(raw);
    const idxCols = nrpResolverIndicesColumnas(lineas);
    const filasProcesadas = [];

    for (const linea of lineas) {
        const cols = linea.split("\t").map(c => c.replace(/[\u00a0\u202f]/g, " ").trim());
        if (cols.length < 2) continue;

        const deviceId = nrpNormalizarId(cols[idxCols.deviceId] || "");
        if (!deviceId || /^device\s*id$/i.test(deviceId)) continue;

        const accountNo = cols[idxCols.accountNo] || "";
        const descripcion = cols[idxCols.descripcion] || cols[2] || "";
        const hallazgoFecha = nrpBuscarFechaEnFila(cols, idxCols);
        const { ip, phone } = nrpExtraerIpYPhone(cols, idxCols);
        const deviceType = cols[idxCols.deviceType] || "";
        const state = cols[idxCols.state] || "";
        const city = cols[idxCols.city] || "";
        const principalRespaldo = nrpInterpretarBackup(cols, idxCols);

        const desfase = nrpExtraerDesfase(descripcion);
        const fechas = nrpAplicarDesfase(hallazgoFecha.fecha, hallazgoFecha.texto, desfase);
        const estado = nrpDescribirAntiguedad(fechas.corregida);

        const existenteEnReporte = nrpReporteMap.get(deviceId);
        const anomaliaInicial = existenteEnReporte ? nrpNormalizarAnomalia(existenteEnReporte.anomalia) : "";

        const filaObj = {
            _idxOriginal: filasProcesadas.length + 1,
            deviceId,
            accountNo,
            descripcion,
            desfase,
            tieneDesfase: desfase !== "Sin desfase",
            fechaOriginal: fechas.original,
            fechaCorregida: fechas.corregida,
            tsOriginal: hallazgoFecha.fecha ? hallazgoFecha.fecha.getTime() : 0,
            tsCorregida: fechas.fechaCorregidaObj ? fechas.fechaCorregidaObj.getTime() : 0,
            estadoTexto: estado.texto,
            diasAtraso: estado.dias,
            claseFila: estado.claseFila,
            claseBadge: estado.claseBadge,
            alDia: estado.alDia,
            ip,
            phone,
            deviceType,
            state,
            city,
            principalRespaldo,
            anomalia: anomaliaInicial
        };

        filasProcesadas.push(filaObj);

        if (existenteEnReporte) {
            nrpReporteMap.set(deviceId, nrpConstruirObjetoReporte(filaObj, anomaliaInicial));
        }
    }

    nrpUltimasFilasCalculadas = filasProcesadas;
    localStorage.setItem(NRP_STORAGE_ULTIMA_TABLA, JSON.stringify(filasProcesadas));
    nrpGuardarParaReportar();

    nrpActualizarContadorFilas(filasProcesadas);
    nrpAplicarFiltrosYOrden();
    nrpRenderizarParaReportar();
    nrpMostrarAviso(`Procesadas ${filasProcesadas.length} filas NRP.`);
}

function nrpConstruirObjetoReporte(fila, anomalia) {
    const codigo = fila.accountNo || "";
    const nombre = fila.descripcion || "";
    const medidor = nrpNormalizarId(fila.deviceId || "");
    return {
        codigo,
        nombre,
        medidor,
        tipo: fila.deviceType || "",
        delegacion: fila.state || "",
        localidad: fila.city || "",
        direccion: nrpBuscarDireccionPorFrt(codigo, nombre),
        principalRespaldo: nrpNormalizarPrincipalRespaldo(fila.principalRespaldo),
        lastRead: fila.fechaOriginal || fila.fechaCorregida || "",
        ip: fila.ip || "",
        phone: fila.phone || "",
        anomalia: nrpNormalizarAnomalia(anomalia)
    };
}


function nrpEnviarAReporte(idxOriginal) {
    const fila = nrpUltimasFilasCalculadas.find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    const idNorm = nrpNormalizarId(fila.deviceId);
    nrpReporteMap.set(idNorm, nrpConstruirObjetoReporte(fila, fila.anomalia || ""));
    nrpGuardarParaReportar();
    nrpRenderizarParaReportar();
    nrpAplicarFiltrosYOrden();
    if (typeof window.notificarCambioReporte === "function") {
        window.notificarCambioReporte("NRP", `Agregado ${idNorm}`);
    }
    nrpMostrarAviso(`Medidor ${idNorm} marcado como En reporte.`);
}

function nrpQuitarDeReporte(medidor) {
    const idNorm = nrpNormalizarId(medidor);
    const item = nrpReporteMap.get(idNorm);
    const etiquetaCodigo = item && item.codigo ? String(item.codigo).trim() : idNorm;
    const nombreMedidor = item && item.nombre ? String(item.nombre).trim() : "Sin nombre";

    nrpSolicitarConfirmacion({
        titulo: "Quitar de reporte",
        mensaje: `¿Desea quitar ${etiquetaCodigo} "${nombreMedidor}" de reporte?`,
        textoConfirmar: "Sí, quitar",
        onConfirm: () => {
            nrpReporteMap.delete(idNorm);
            nrpGuardarParaReportar();
            nrpRenderizarParaReportar();
            nrpAplicarFiltrosYOrden();
            if (typeof window.notificarCambioReporte === "function") {
                window.notificarCambioReporte("NRP", `Quitado ${idNorm}`);
            }
            nrpMostrarAviso(`Medidor ${idNorm} quitado de Para reportar.`);
        }
    });
}

function nrpVaciarParaReportar() {
    if (nrpReporteMap.size === 0) {
        nrpMostrarAviso("La lista Para reportar ya está vacía.");
        return;
    }

    nrpSolicitarConfirmacion({
        titulo: "Vaciar Para reportar",
        mensaje: `¿Deseas vaciar todos los ${nrpReporteMap.size} registros de la lista Para reportar?`,
        textoConfirmar: "Sí, vaciar",
        onConfirm: () => {
            nrpReporteMap.clear();
            nrpGuardarParaReportar();
            nrpRenderizarParaReportar();
            nrpAplicarFiltrosYOrden();
            if (typeof window.notificarCambioReporte === "function") {
                window.notificarCambioReporte("NRP", "Lista vaciada");
            }
            nrpMostrarAviso("Lista Para reportar vaciada.");
        }
    });
}

function nrpCambiarAnomaliaFila(idxOriginal, nuevaAnomalia) {
    const normalizada = nrpNormalizarAnomalia(nuevaAnomalia);
    if (!NRP_ANOMALIAS_VALIDAS.includes(normalizada)) return;

    const fila = nrpUltimasFilasCalculadas.find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    fila.anomalia = normalizada;
    localStorage.setItem(NRP_STORAGE_ULTIMA_TABLA, JSON.stringify(nrpUltimasFilasCalculadas));

    const idNorm = nrpNormalizarId(fila.deviceId);
    if (nrpReporteMap.has(idNorm)) {
        const item = nrpReporteMap.get(idNorm);
        item.anomalia = normalizada;
        nrpReporteMap.set(idNorm, item);
        nrpGuardarParaReportar();
        nrpRenderizarParaReportar();
    }

    nrpAplicarFiltrosYOrden();
    nrpMostrarAviso(normalizada ? `Anomalía: ${normalizada}` : "Anomalía en blanco.");
}

function nrpCambiarAnomaliaReporte(medidor, nuevaAnomalia) {
    const normalizada = nrpNormalizarAnomalia(nuevaAnomalia);
    if (!NRP_ANOMALIAS_VALIDAS.includes(normalizada)) return;
    const idNorm = nrpNormalizarId(medidor);
    const item = nrpReporteMap.get(idNorm);
    if (!item) return;

    item.anomalia = normalizada;
    nrpReporteMap.set(idNorm, item);
    nrpGuardarParaReportar();

    const filaEnTabla = nrpUltimasFilasCalculadas.find(f => nrpNormalizarId(f.deviceId) === idNorm);
    if (filaEnTabla) {
        filaEnTabla.anomalia = normalizada;
        localStorage.setItem(NRP_STORAGE_ULTIMA_TABLA, JSON.stringify(nrpUltimasFilasCalculadas));
    }

    nrpRenderizarParaReportar();
    nrpAplicarFiltrosYOrden();
    nrpMostrarAviso(normalizada ? `Anomalía: ${normalizada}` : "Anomalía en blanco.");
}

function nrpObtenerTerminosBusqueda() {
    const input = document.getElementById("filtroCodigos");
    if (!input) return [];
    return input.value
        .split(/[\s,;\t\r\n]+/)
        .map(t => t.trim().toLowerCase())
        .filter(Boolean);
}

function nrpLimpiarFiltroCodigos() {
    const input = document.getElementById("filtroCodigos");
    if (input) {
        input.value = "";
        nrpAplicarFiltrosYOrden();
        nrpMostrarAviso("Búsqueda por código/medidor limpiada.");
    }
}

function nrpToggleFiltro(nombreFiltro) {
    if (nombreFiltro === "todos") {
        nrpFiltrosActivos = new Set(["todos"]);
    } else {
        nrpFiltrosActivos.delete("todos");
        if (nrpFiltrosActivos.has(nombreFiltro)) {
            nrpFiltrosActivos.delete(nombreFiltro);
        } else {
            nrpFiltrosActivos.add(nombreFiltro);
        }
        if (nrpFiltrosActivos.size === 0) {
            nrpFiltrosActivos.add("todos");
        }
    }
    nrpSincronizarChips();
    nrpAplicarFiltrosYOrden();
}

function nrpLimpiarFiltros() {
    nrpFiltrosActivos = new Set(["todos"]);
    nrpOrdenActual = { campo: null, direccion: "asc" };
    const input = document.getElementById("filtroCodigos");
    if (input) input.value = "";
    const selAnom = document.getElementById("filtroTipoAnomalia");
    if (selAnom) selAnom.value = "";
    nrpSincronizarChips();
    nrpActualizarIndicadoresOrden();
    nrpAplicarFiltrosYOrden();
    nrpMostrarAviso("Filtros y orden restablecidos.");
}

function nrpSincronizarChips() {
    document.querySelectorAll(".chip[data-filtro]").forEach(btn => {
        const f = btn.getAttribute("data-filtro");
        btn.classList.toggle("active", nrpFiltrosActivos.has(f));
    });
}

function nrpCumpleFiltros(fila) {
    const terminos = nrpObtenerTerminosBusqueda();
    if (terminos.length > 0) {
        const medidor = String(fila.deviceId || "").toLowerCase();
        const account = String(fila.accountNo || "").toLowerCase();
        const ip = String(fila.ip || "").toLowerCase();
        const phone = String(fila.phone || "").toLowerCase();
        const coincideAlguno = terminos.some(
            t => medidor.includes(t) || account.includes(t) || ip.includes(t) || phone.includes(t)
        );
        if (!coincideAlguno) return false;
    }

    const tipoAnomSeleccionado = document.getElementById("filtroTipoAnomalia")?.value || "";
    if (tipoAnomSeleccionado && nrpNormalizarAnomalia(fila.anomalia) !== tipoAnomSeleccionado) {
        return false;
    }

    if (nrpFiltrosActivos.has("todos") || nrpFiltrosActivos.size === 0) return true;

    for (const f of nrpFiltrosActivos) {
        if (f === "aldia" && fila.alDia) return true;
        if (f === "ayer" && fila.diasAtraso === 1) return true;
        if (f === "2dias" && fila.diasAtraso === 2) return true;
        if (f === "desfase" && fila.tieneDesfase) return true;
        if (f === "atrasados" && !fila.alDia) return true;
        if (f === "anomalias" && Boolean(nrpNormalizarAnomalia(fila.anomalia))) return true;
    }
    return false;
}

function nrpOrdenarPor(campo) {
    if (nrpOrdenActual.campo === campo) {
        nrpOrdenActual.direccion = nrpOrdenActual.direccion === "asc" ? "desc" : "asc";
    } else {
        nrpOrdenActual.campo = campo;
        nrpOrdenActual.direccion = "asc";
    }
    nrpActualizarIndicadoresOrden();
    nrpAplicarFiltrosYOrden();
}

function nrpActualizarIndicadoresOrden() {
    document.querySelectorAll("th.sortable").forEach(th => {
        const campo = th.getAttribute("data-sort");
        th.classList.remove("sort-asc", "sort-desc");
        if (nrpOrdenActual.campo === campo) {
            th.classList.add(nrpOrdenActual.direccion === "asc" ? "sort-asc" : "sort-desc");
        }
    });
}

function nrpObtenerFilasVisibles() {
    let lista = nrpUltimasFilasCalculadas.filter(nrpCumpleFiltros);

    if (nrpOrdenActual.campo) {
        const dir = nrpOrdenActual.direccion === "asc" ? 1 : -1;
        lista = [...lista].sort((a, b) => {
            switch (nrpOrdenActual.campo) {
                case "idx":
                    return (a._idxOriginal - b._idxOriginal) * dir;
                case "deviceId":
                    return ((Number(a.deviceId) || 0) - (Number(b.deviceId) || 0)) * dir || String(a.deviceId).localeCompare(String(b.deviceId)) * dir;
                case "accountNo":
                    return String(a.accountNo || "").localeCompare(String(b.accountNo || ""), "es", { numeric: true }) * dir;
                case "estado":
                    return (a.diasAtraso - b.diasAtraso) * dir;
                case "desfase":
                    return String(a.desfase).localeCompare(String(b.desfase), "es") * dir;
                case "original":
                    return (a.tsOriginal - b.tsOriginal) * dir;
                case "corregida":
                    return ((a.tsCorregida ?? a.tsOriginal) - (b.tsCorregida ?? b.tsOriginal)) * dir;
                default:
                    return String(a[nrpOrdenActual.campo] || "").localeCompare(String(b[nrpOrdenActual.campo] || ""), "es") * dir;
            }
        });
    }

    return lista;
}

function nrpAplicarFiltrosYOrden() {
    const visibles = nrpObtenerFilasVisibles();
    nrpRenderizarTabla(visibles);
}

function nrpRenderizarSelectorAnomalia(anomaliaActual, handlerJs) {
    const actual = nrpNormalizarAnomalia(anomaliaActual);
    const cls = nrpClasePorAnomalia(actual);
    const opciones = NRP_ANOMALIAS_VALIDAS.map(op => {
        const selected = op === actual ? "selected" : "";
        return `<option value="${nrpEscaparHtml(op)}" ${selected}>${nrpEscaparHtml(op)}</option>`;
    }).join("");

    return `
        <select class="select-anomalia ${cls}" onchange="${handlerJs}">
            ${opciones}
        </select>
    `;
}

function nrpRenderizarTabla(filas) {
    const tbody = document.querySelector("#tablaCalculos tbody");
    if (!filas || filas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="12" class="empty-msg">Sin registros que coincidan con el filtro seleccionado.</td></tr>`;
        return;
    }

    tbody.innerHTML = filas.map((f, idx) => {
        const anomNorm = nrpNormalizarAnomalia(f.anomalia);
        const clasesTr = [f.claseFila, nrpClaseFilaPorAnomalia(anomNorm)].filter(Boolean).join(" ");
        const yaEnReporte = nrpReporteMap.has(nrpNormalizarId(f.deviceId));
        return `
            <tr class="${clasesTr}">
                <td><strong>${idx + 1}</strong></td>
                <td>${nrpEscaparHtml(f.deviceId)}</td>
                <td>${nrpEscaparHtml(f.accountNo)}</td>
                <td>${nrpEscaparHtml(f.descripcion)}</td>
                <td><span class="badge ${f.claseBadge}">${nrpEscaparHtml(f.estadoTexto)}</span></td>
                <td>${nrpEscaparHtml(f.desfase)}</td>
                <td>${nrpEscaparHtml(f.fechaOriginal)}</td>
                <td>${nrpEscaparHtml(f.fechaCorregida)}</td>
                <td>${nrpEscaparHtml(f.ip)}</td>
                <td>${nrpEscaparHtml(f.phone)}</td>
                <td>${nrpRenderizarSelectorAnomalia(anomNorm, `nrpCambiarAnomaliaFila(${f._idxOriginal}, this.value)`)}</td>
                <td>
                    <button class="btn ${yaEnReporte ? "btn-success" : "btn-primary"} btn-sm" type="button" onclick="nrpEnviarAReporte(${f._idxOriginal})">
                        ${yaEnReporte ? "En reporte" : "Enviar a reporte"}
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function nrpRenderizarParaReportar() {
    const tbody = document.querySelector("#tablaParaReportar tbody");
    const badge = document.getElementById("contadorReporte");
    const lista = Array.from(nrpReporteMap.values());

    if (badge) {
        badge.textContent = `${lista.length} ${lista.length === 1 ? "en reporte" : "en reporte"}`;
    }

    if (!tbody) return;

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="14" class="empty-msg">Usa <strong>Enviar a reporte</strong> en los resultados para agregar medidores aquí.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map((m, idx) => {
        const anomNorm = nrpNormalizarAnomalia(m.anomalia);
        const prNorm = nrpNormalizarPrincipalRespaldo(m.principalRespaldo);
        const clsFila = nrpClaseFilaPorAnomalia(anomNorm);
        const dirMostrada = nrpBuscarDireccionPorFrt(m.codigo, m.nombre) || m.direccion || "";
        return `
            <tr class="${clsFila}">
                <td><strong>${idx + 1}</strong></td>
                <td>${nrpEscaparHtml(m.codigo)}</td>
                <td>${nrpEscaparHtml(m.nombre)}</td>
                <td>${nrpEscaparHtml(m.medidor)}</td>
                <td>${nrpEscaparHtml(m.tipo)}</td>
                <td>${nrpEscaparHtml(m.delegacion)}</td>
                <td>${nrpEscaparHtml(m.localidad)}</td>
                <td>${nrpEscaparHtml(dirMostrada)}</td>
                <td>${nrpEscaparHtml(prNorm)}</td>
                <td>${nrpEscaparHtml(m.lastRead)}</td>
                <td>${nrpEscaparHtml(m.ip)}</td>
                <td>${nrpEscaparHtml(m.phone)}</td>
                <td>${nrpRenderizarSelectorAnomalia(anomNorm, `nrpCambiarAnomaliaReporte('${nrpEscaparAttr(m.medidor)}', this.value)`)}</td>
                <td>
                    <button class="btn btn-danger btn-sm" type="button" onclick="nrpQuitarDeReporte('${nrpEscaparAttr(m.medidor)}')">
                        Quitar de reporte
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function nrpLimpiarCajaEntrada() {
    document.getElementById("txtEntrada").value = "";
    nrpMostrarAviso("Caja de pegado limpia.");
}

function nrpLimpiarTodo() {
    nrpSolicitarConfirmacion({
        titulo: "Limpiar todo",
        mensaje: "¿Deseas limpiar los datos pegados, los resultados calculados y la lista Para reportar?",
        textoConfirmar: "Sí, limpiar todo",
        onConfirm: () => {
            document.getElementById("txtEntrada").value = "";
            document.getElementById("contadorFilas").textContent = "0 filas";
            nrpUltimasFilasCalculadas = [];
            nrpFiltrosActivos = new Set(["todos"]);
            nrpOrdenActual = { campo: null, direccion: "asc" };
            nrpReporteMap.clear();
            localStorage.removeItem(NRP_STORAGE_ULTIMA_TABLA);
            localStorage.removeItem(NRP_STORAGE_REPORTE);
            localStorage.removeItem(NRP_STORAGE_TEXTO_RAW);
            const input = document.getElementById("filtroCodigos");
            if (input) input.value = "";
            const selAnom = document.getElementById("filtroTipoAnomalia");
            if (selAnom) selAnom.value = "";
            nrpSincronizarChips();
            nrpActualizarIndicadoresOrden();
            nrpRenderizarTabla([]);
            nrpRenderizarParaReportar();
            nrpMostrarAviso("Todo limpio.");
        }
    });
}

function nrpCopiarColumnasCalculadas() {
    const visibles = nrpObtenerFilasVisibles();
    if (!visibles.length) {
        nrpMostrarAviso("No hay columnas calculadas para copiar.");
        return;
    }

    const lineas = visibles.map(f =>
        [f.estadoTexto, f.desfase, f.fechaOriginal, f.fechaCorregida, f.ip, f.phone || "", nrpNormalizarAnomalia(f.anomalia)].join("\t")
    );

    navigator.clipboard.writeText(lineas.join("\n"))
        .then(() => nrpMostrarAviso(`Copiadas ${visibles.length} filas listas para Excel.`))
        .catch(() => nrpMostrarAviso("No se pudo copiar al portapapeles."));
}

function nrpCopiarParaReportar() {
    const lista = Array.from(nrpReporteMap.values());
    if (!lista.length) {
        nrpMostrarAviso("No hay medidores en Para reportar.");
        return;
    }

    const lineas = lista.map(m => {
        const ip = (m.ip || "").trim();
        const phone = (m.phone || "").trim();
        const ipPhoneCombinado = ip && phone ? `${ip},${phone}` : (ip || phone);
        const dirMostrada = nrpBuscarDireccionPorFrt(m.codigo, m.nombre) || m.direccion || "";
        const prNorm = nrpNormalizarPrincipalRespaldo(m.principalRespaldo);
        const anomNorm = nrpNormalizarAnomalia(m.anomalia);

        return [
            m.codigo,
            m.nombre,
            m.medidor,
            m.tipo,
            m.delegacion,
            m.localidad,
            dirMostrada,
            prNorm,
            m.lastRead,
            ipPhoneCombinado,
            anomNorm
        ].join("\t");
    });

    navigator.clipboard.writeText(lineas.join("\n"))
        .then(() => nrpMostrarAviso("Tabla Para reportar copiada para Excel."))
        .catch(() => nrpMostrarAviso("No se pudo copiar al portapapeles."));
}

function nrpEscaparHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function nrpEscaparAttr(str) {
    return String(str ?? "").replace(/'/g, "\\'");
}
