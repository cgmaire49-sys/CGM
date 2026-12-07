const SE_STORAGE_REPORTE = "aire_se_para_reportar_v1";
const SE_STORAGE_ULTIMA_TABLA = "aire_se_ultima_tabla_v1";
const SE_STORAGE_TEXTO_RAW = "aire_se_texto_raw_v1";

const SE_ANOMALIAS_VALIDAS = [
    "",
    "IP y Puerto No responden",
    "Puerto no responde",
    "IP no responde",
    "Medidor no responde"
];

let seReporteMap = new Map();
let seUltimasFilasCalculadas = [];
let seFiltrosActivos = new Set(["todos"]);
let seOrdenActual = { campo: null, direccion: "asc" };
let _seAccionConfirmacionPendiente = null;

window.addEventListener("DOMContentLoaded", () => {
    seCargarEstadoGuardado();
    seActualizarIndicadoresOrden();
});

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        const modal = document.getElementById("modalConfirmacion");
        if (modal && !modal.hidden) {
            seCerrarModalConfirmacion();
        }
    }
});

function seNormalizarId(id) {
    return String(id ?? "").replace(/[\u00a0\u202f]/g, " ").trim();
}

function seMostrarAviso(mensaje) {
    const toast = document.getElementById("toast");
    if (!toast) return;
    toast.textContent = mensaje;
    toast.classList.add("show");
    clearTimeout(window._seToastTimer);
    window._seToastTimer = setTimeout(() => {
        toast.classList.remove("show");
    }, 2600);
}

function seSolicitarConfirmacion({ titulo, mensaje, textoConfirmar = "Confirmar", onConfirm }) {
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

    _seAccionConfirmacionPendiente = onConfirm;
    elTitulo.textContent = titulo || "Confirmar acción";
    elMensaje.textContent = mensaje || "¿Deseas continuar?";
    btnConfirmar.textContent = textoConfirmar;

    btnConfirmar.onclick = () => {
        const fn = _seAccionConfirmacionPendiente;
        seCerrarModalConfirmacion();
        if (typeof fn === "function") fn();
    };

    btnCancelar.onclick = () => {
        seCerrarModalConfirmacion();
    };

    modal.onclick = (e) => {
        if (e.target === modal) {
            seCerrarModalConfirmacion();
        }
    };

    modal.hidden = false;
    requestAnimationFrame(() => {
        modal.classList.add("show");
    });
    btnConfirmar.focus();
}

function seCerrarModalConfirmacion() {
    const modal = document.getElementById("modalConfirmacion");
    if (!modal) return;
    modal.classList.remove("show");
    _seAccionConfirmacionPendiente = null;
    setTimeout(() => {
        if (!modal.classList.contains("show")) {
            modal.hidden = true;
        }
    }, 180);
}

function seClasePorAnomalia(anomalia) {
    switch (anomalia) {
        case "IP y Puerto No responden":
            return "anom-ip-puerto";
        case "Puerto no responde":
            return "anom-puerto";
        case "IP no responde":
            return "anom-ip";
        case "Medidor no responde":
            return "anom-medidor";
        default:
            return "";
    }
}

function seClaseFilaPorAnomalia(anomalia) {
    const base = seClasePorAnomalia(anomalia);
    return base ? `fila-${base}` : "";
}

function seCargarEstadoGuardado() {
    try {
        const textoGuardado = localStorage.getItem(SE_STORAGE_TEXTO_RAW);
        const txtEntrada = document.getElementById("txtEntrada");
        if (textoGuardado && txtEntrada && !txtEntrada.value.trim()) {
            txtEntrada.value = textoGuardado;
        }

        const guardados = JSON.parse(localStorage.getItem(SE_STORAGE_REPORTE) || "[]");
        seReporteMap = new Map(
            guardados
                .filter(item => item && seNormalizarId(item.medidor))
                .map(item => {
                    const med = seNormalizarId(item.medidor);
                    return [
                        med,
                        {
                            ...item,
                            medidor: med,
                            codigo: seNormalizarId(item.codigo || item.socketId || ""),
                            direccion: seNormalizarId(item.direccion || item.commAddress || ""),
                            subestacion: seNormalizarId(item.subestacion || item.customerId || ""),
                            principalRespaldo: item.principalRespaldo || "Principal"
                        }
                    ];
                })
        );

        const ultimaTabla = JSON.parse(localStorage.getItem(SE_STORAGE_ULTIMA_TABLA) || "[]");
        if (Array.isArray(ultimaTabla) && ultimaTabla.length > 0) {
            seUltimasFilasCalculadas = ultimaTabla.map((f, i) => ({
                ...f,
                deviceId: seNormalizarId(f.deviceId),
                socketId: seNormalizarId(f.socketId || f.accountNo || ""),
                commAddress: seNormalizarId(f.commAddress || ""),
                subestacion: seNormalizarId(f.subestacion || f.customerId || ""),
                ip: f.ip || "",
                phone: f.phone || "",
                principalRespaldo: f.principalRespaldo || "Principal",
                anomalia: SE_ANOMALIAS_VALIDAS.includes(f.anomalia) ? f.anomalia : "",
                _idxOriginal: f._idxOriginal ?? i + 1
            }));
            seAplicarFiltrosYOrden();
            seActualizarContadorFilas(seUltimasFilasCalculadas);
        }
    } catch (err) {
        console.error("Error cargando estado SE_:", err);
    }
    seRenderizarParaReportar();
}

function seGuardarParaReportar() {
    localStorage.setItem(SE_STORAGE_REPORTE, JSON.stringify(Array.from(seReporteMap.values())));
}

function seActualizarContadorFilas(filas) {
    const el = document.getElementById("contadorFilas");
    if (!el) return;
    const alDia = filas.filter(f => f.alDia).length;
    el.textContent = `${filas.length} filas (${alDia} al día)`;
}

function seReconstruirFilasDesdeTexto(raw) {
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

function seResolverIndicesColumnas(filasReconstruidas) {
    const defaults = {
        deviceId: 0,
        socketId: 2,
        descripcion: 3,
        lastLoadProfile: 4,
        ipPhone: 5,
        ip: -1,
        phone: -1,
        deviceType: 6,
        state: 7,
        city: 8,
        customerId: 9,
        commAddress: 10,
        isBackup: 11
    };

    for (const fila of filasReconstruidas) {
        const cols = fila.split("\t").map(c => c.replace(/[\u00a0\u202f]/g, " ").trim().toLowerCase());
        if (cols.some(c => c === "device id" || c === "socket id" || c === "comm address")) {
            const idx = { ...defaults };
            cols.forEach((h, i) => {
                if (h === "device id") idx.deviceId = i;
                else if (h === "socket id") idx.socketId = i;
                else if (h === "description" || h === "name") idx.descripcion = i;
                else if (h.includes("last load profile")) idx.lastLoadProfile = i;
                else if (h === "ip") idx.ip = i;
                else if (h === "phone") idx.phone = i;
                else if (h.includes("phone") && h.includes("ip")) idx.ipPhone = i;
                else if (h.includes("device type")) idx.deviceType = i;
                else if (h === "state") idx.state = i;
                else if (h === "city") idx.city = i;
                else if (h.includes("customer id")) idx.customerId = i;
                else if (h.includes("comm address")) idx.commAddress = i;
                else if (h.includes("backup")) idx.isBackup = i;
            });
            return idx;
        }
    }
    return defaults;
}

function seInterpretarBackup(cols, idx) {
    const rawBackup = idx.isBackup >= 0 && cols[idx.isBackup] !== undefined
        ? cols[idx.isBackup].trim().toLowerCase()
        : "";

    if (rawBackup === "1" || rawBackup === "true" || rawBackup === "respaldo" || rawBackup === "backup") {
        return "Respaldo";
    }
    return "Principal";
}

function seExtraerIpYPhone(cols, idx) {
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
                } else if (/^\+?\d{2,}$/.test(p)) {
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

function seParsearFechaColombiana(fechaStr) {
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

function seBuscarFechaEnFila(cols, idx) {
    const candidatos = [cols[idx.lastLoadProfile], cols[4], cols[5], cols[3]];
    for (const cand of candidatos) {
        if (!cand) continue;
        const parsed = seParsearFechaColombiana(cand);
        if (parsed) {
            return { texto: cand.replace(/[\u00a0\u202f]/g, " ").trim(), fecha: parsed };
        }
    }
    return { texto: (cols[idx.lastLoadProfile] || "").trim() || "Sin fecha", fecha: null };
}

function seFormatearFechaCO(fecha) {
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

function seExtraerDesfase(descripcion) {
    if (!descripcion) return "Sin desfase";
    const texto = String(descripcion).replace(/[\u00a0\u202f]/g, " ");
    const match = texto.match(/\(?\s*DESFASE\s+([0-9]+\s*H(?:\s*[_-]?\s*[0-9]+\s*MIN)?|[0-9]+\s*MIN)\s*\)?/i);
    if (!match || !match[1]) return "Sin desfase";
    return match[1].replace(/\s+/g, " ").trim().toUpperCase();
}

function seAplicarDesfase(fechaObj, fechaOriginalStr, desfaseTexto) {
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
        corregida: seFormatearFechaCO(copia),
        fechaCorregidaObj: copia
    };
}

function seDescribirAntiguedad(fechaCorregidaStr) {
    const fechaEval = seParsearFechaColombiana(fechaCorregidaStr);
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

function seProcesarDatos() {
    const raw = document.getElementById("txtEntrada").value;
    if (!raw.trim()) {
        seMostrarAviso("Pega primero los datos del sistema.");
        return;
    }

    localStorage.setItem(SE_STORAGE_TEXTO_RAW, raw);

    const lineas = seReconstruirFilasDesdeTexto(raw);
    const idxCols = seResolverIndicesColumnas(lineas);
    const filasProcesadas = [];

    for (const linea of lineas) {
        const cols = linea.split("\t").map(c => c.replace(/[\u00a0\u202f]/g, " ").trim());
        if (cols.length < 2) continue;

        const deviceId = seNormalizarId(cols[idxCols.deviceId] || "");
        if (!deviceId || /^device\s*id$/i.test(deviceId)) continue;

        const socketId = seNormalizarId(cols[idxCols.socketId] || "");
        const descripcion = seNormalizarId(cols[idxCols.descripcion] || cols[3] || "");
        const hallazgoFecha = seBuscarFechaEnFila(cols, idxCols);
        const { ip, phone } = seExtraerIpYPhone(cols, idxCols);
        const deviceType = seNormalizarId(cols[idxCols.deviceType] || "");
        const state = seNormalizarId(cols[idxCols.state] || "");
        const city = seNormalizarId(cols[idxCols.city] || "");
        const subestacion = seNormalizarId(cols[idxCols.customerId] || "");
        const commAddress = seNormalizarId(cols[idxCols.commAddress] || "");
        const principalRespaldo = seInterpretarBackup(cols, idxCols);

        const desfase = seExtraerDesfase(descripcion);
        const fechas = seAplicarDesfase(hallazgoFecha.fecha, hallazgoFecha.texto, desfase);
        const estado = seDescribirAntiguedad(fechas.corregida);

        const existenteEnReporte = seReporteMap.get(deviceId);
        const anomaliaInicial = existenteEnReporte ? existenteEnReporte.anomalia || "" : "";

        const filaObj = {
            _idxOriginal: filasProcesadas.length + 1,
            deviceId,
            socketId,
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
            commAddress,
            subestacion,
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
            seReporteMap.set(deviceId, seConstruirObjetoReporte(filaObj, anomaliaInicial));
        }
    }

    seUltimasFilasCalculadas = filasProcesadas;
    localStorage.setItem(SE_STORAGE_ULTIMA_TABLA, JSON.stringify(filasProcesadas));
    seGuardarParaReportar();

    seActualizarContadorFilas(filasProcesadas);
    seAplicarFiltrosYOrden();
    seRenderizarParaReportar();
    seMostrarAviso(`Procesadas ${filasProcesadas.length} filas SE_.`);
}

function seConstruirObjetoReporte(fila, anomalia) {
    const codigo = seNormalizarId(fila.socketId || "");
    const medidor = seNormalizarId(fila.deviceId || "");
    return {
        codigo,
        nombre: fila.descripcion || "",
        medidor,
        tipo: fila.deviceType || "",
        delegacion: fila.state || "",
        localidad: fila.city || "",
        direccion: seNormalizarId(fila.commAddress || ""),
        subestacion: seNormalizarId(fila.subestacion || ""),
        lastRead: fila.fechaCorregida || fila.fechaOriginal || "",
        ip: fila.ip || "",
        phone: fila.phone || "",
        principalRespaldo: fila.principalRespaldo || "Principal",
        anomalia: anomalia || ""
    };
}

function seEnviarAReporte(idxOriginal) {
    const fila = seUltimasFilasCalculadas.find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    const idNorm = seNormalizarId(fila.deviceId);
    seReporteMap.set(idNorm, seConstruirObjetoReporte(fila, fila.anomalia || ""));
    seGuardarParaReportar();
    seRenderizarParaReportar();
    seAplicarFiltrosYOrden();
    if (typeof window.notificarCambioReporte === "function") {
        window.notificarCambioReporte("SE", `Agregado ${fila.socketId || idNorm}`);
    }
    seMostrarAviso(`Socket ${fila.socketId || idNorm} marcado como En reporte.`);
}

function seQuitarDeReporte(medidor) {
    const idNorm = seNormalizarId(medidor);
    const item = seReporteMap.get(idNorm);
    const etiquetaCodigo = item && item.codigo ? String(item.codigo).trim() : idNorm;
    const nombreMedidor = item && item.nombre ? String(item.nombre).trim() : "Sin nombre";

    seSolicitarConfirmacion({
        titulo: "Quitar de reporte SE_",
        mensaje: `¿Desea quitar ${etiquetaCodigo} "${nombreMedidor}" de reporte?`,
        textoConfirmar: "Sí, quitar",
        onConfirm: () => {
            seReporteMap.delete(idNorm);
            seGuardarParaReportar();
            seRenderizarParaReportar();
            seAplicarFiltrosYOrden();
            if (typeof window.notificarCambioReporte === "function") {
                window.notificarCambioReporte("SE", `Quitado ${etiquetaCodigo}`);
            }
            seMostrarAviso(`Registro ${etiquetaCodigo} quitado de Para reportar.`);
        }
    });
}

function seVaciarParaReportar() {
    if (seReporteMap.size === 0) {
        seMostrarAviso("La lista Para reportar ya está vacía.");
        return;
    }

    seSolicitarConfirmacion({
        titulo: "Vaciar Para reportar SE_",
        mensaje: `¿Deseas vaciar todos los ${seReporteMap.size} registros de la lista Para reportar?`,
        textoConfirmar: "Sí, vaciar",
        onConfirm: () => {
            seReporteMap.clear();
            seGuardarParaReportar();
            seRenderizarParaReportar();
            seAplicarFiltrosYOrden();
            if (typeof window.notificarCambioReporte === "function") {
                window.notificarCambioReporte("SE", "Lista vaciada");
            }
            seMostrarAviso("Lista Para reportar vaciada.");
        }
    });
}

function seCambiarAnomaliaFila(idxOriginal, nuevaAnomalia) {
    if (!SE_ANOMALIAS_VALIDAS.includes(nuevaAnomalia)) return;

    const fila = seUltimasFilasCalculadas.find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    fila.anomalia = nuevaAnomalia;
    localStorage.setItem(SE_STORAGE_ULTIMA_TABLA, JSON.stringify(seUltimasFilasCalculadas));

    const idNorm = seNormalizarId(fila.deviceId);
    if (seReporteMap.has(idNorm)) {
        const item = seReporteMap.get(idNorm);
        item.anomalia = nuevaAnomalia;
        seReporteMap.set(idNorm, item);
        seGuardarParaReportar();
        seRenderizarParaReportar();
    }

    seAplicarFiltrosYOrden();
    seMostrarAviso(nuevaAnomalia ? `Anomalía: ${nuevaAnomalia}` : "Anomalía en blanco.");
}

function seCambiarAnomaliaReporte(medidor, nuevaAnomalia) {
    if (!SE_ANOMALIAS_VALIDAS.includes(nuevaAnomalia)) return;
    const idNorm = seNormalizarId(medidor);
    const item = seReporteMap.get(idNorm);
    if (!item) return;

    item.anomalia = nuevaAnomalia;
    seReporteMap.set(idNorm, item);
    seGuardarParaReportar();

    const filaEnTabla = seUltimasFilasCalculadas.find(f => seNormalizarId(f.deviceId) === idNorm);
    if (filaEnTabla) {
        filaEnTabla.anomalia = nuevaAnomalia;
        localStorage.setItem(SE_STORAGE_ULTIMA_TABLA, JSON.stringify(seUltimasFilasCalculadas));
    }

    seRenderizarParaReportar();
    seAplicarFiltrosYOrden();
    seMostrarAviso(nuevaAnomalia ? `Anomalía: ${nuevaAnomalia}` : "Anomalía en blanco.");
}

function seObtenerTerminosBusqueda() {
    const input = document.getElementById("filtroCodigos");
    if (!input) return [];
    return input.value
        .split(/[\s,;\t\r\n]+/)
        .map(t => t.trim().toLowerCase())
        .filter(Boolean);
}

function seLimpiarFiltroCodigos() {
    const input = document.getElementById("filtroCodigos");
    if (input) {
        input.value = "";
        seAplicarFiltrosYOrden();
        seMostrarAviso("Búsqueda limpiada.");
    }
}

function seToggleFiltro(nombreFiltro) {
    if (nombreFiltro === "todos") {
        seFiltrosActivos = new Set(["todos"]);
    } else {
        seFiltrosActivos.delete("todos");
        if (seFiltrosActivos.has(nombreFiltro)) {
            seFiltrosActivos.delete(nombreFiltro);
        } else {
            seFiltrosActivos.add(nombreFiltro);
        }
        if (seFiltrosActivos.size === 0) {
            seFiltrosActivos.add("todos");
        }
    }
    seSincronizarChips();
    seAplicarFiltrosYOrden();
}

function seLimpiarFiltros() {
    seFiltrosActivos = new Set(["todos"]);
    seOrdenActual = { campo: null, direccion: "asc" };
    const input = document.getElementById("filtroCodigos");
    if (input) input.value = "";
    const selAnom = document.getElementById("filtroTipoAnomalia");
    if (selAnom) selAnom.value = "";
    seSincronizarChips();
    seActualizarIndicadoresOrden();
    seAplicarFiltrosYOrden();
    seMostrarAviso("Filtros y orden restablecidos.");
}

function seSincronizarChips() {
    document.querySelectorAll(".chip[data-filtro]").forEach(btn => {
        const f = btn.getAttribute("data-filtro");
        btn.classList.toggle("active", seFiltrosActivos.has(f));
    });
}

function seCumpleFiltros(fila) {
    const terminos = seObtenerTerminosBusqueda();
    if (terminos.length > 0) {
        const medidor = String(fila.deviceId || "").toLowerCase();
        const socket = String(fila.socketId || "").toLowerCase();
        const sub = String(fila.subestacion || "").toLowerCase();
        const comm = String(fila.commAddress || "").toLowerCase();
        const ip = String(fila.ip || "").toLowerCase();
        const phone = String(fila.phone || "").toLowerCase();
        const coincideAlguno = terminos.some(
            t => medidor.includes(t) || socket.includes(t) || sub.includes(t) || comm.includes(t) || ip.includes(t) || phone.includes(t)
        );
        if (!coincideAlguno) return false;
    }

    const tipoAnomSeleccionado = document.getElementById("filtroTipoAnomalia")?.value || "";
    if (tipoAnomSeleccionado && fila.anomalia !== tipoAnomSeleccionado) {
        return false;
    }

    if (seFiltrosActivos.has("todos") || seFiltrosActivos.size === 0) return true;

    for (const f of seFiltrosActivos) {
        if (f === "aldia" && fila.alDia) return true;
        if (f === "ayer" && fila.diasAtraso === 1) return true;
        if (f === "2dias" && fila.diasAtraso === 2) return true;
        if (f === "desfase" && fila.tieneDesfase) return true;
        if (f === "atrasados" && !fila.alDia) return true;
        if (f === "anomalias" && Boolean(fila.anomalia)) return true;
    }
    return false;
}

function seOrdenarPor(campo) {
    if (seOrdenActual.campo === campo) {
        seOrdenActual.direccion = seOrdenActual.direccion === "asc" ? "desc" : "asc";
    } else {
        seOrdenActual.campo = campo;
        seOrdenActual.direccion = "asc";
    }
    seActualizarIndicadoresOrden();
    seAplicarFiltrosYOrden();
}

function seActualizarIndicadoresOrden() {
    document.querySelectorAll("th.sortable").forEach(th => {
        const campo = th.getAttribute("data-sort");
        th.classList.remove("sort-asc", "sort-desc");
        if (seOrdenActual.campo === campo) {
            th.classList.add(seOrdenActual.direccion === "asc" ? "sort-asc" : "sort-desc");
        }
    });
}

function seObtenerFilasVisibles() {
    let lista = seUltimasFilasCalculadas.filter(seCumpleFiltros);

    if (seOrdenActual.campo) {
        const dir = seOrdenActual.direccion === "asc" ? 1 : -1;
        lista = [...lista].sort((a, b) => {
            switch (seOrdenActual.campo) {
                case "idx":
                    return (a._idxOriginal - b._idxOriginal) * dir;
                case "deviceId":
                    return ((Number(a.deviceId) || 0) - (Number(b.deviceId) || 0)) * dir || String(a.deviceId).localeCompare(String(b.deviceId)) * dir;
                case "estado":
                    return (a.diasAtraso - b.diasAtraso) * dir;
                case "desfase":
                    return String(a.desfase).localeCompare(String(b.desfase), "es") * dir;
                case "original":
                    return (a.tsOriginal - b.tsOriginal) * dir;
                case "corregida":
                    return ((a.tsCorregida ?? a.tsOriginal) - (b.tsCorregida ?? b.tsOriginal)) * dir;
                default:
                    return String(a[seOrdenActual.campo] || "").localeCompare(String(b[seOrdenActual.campo] || ""), "es", { numeric: true }) * dir;
            }
        });
    }

    return lista;
}

function seAplicarFiltrosYOrden() {
    const visibles = seObtenerFilasVisibles();
    seRenderizarTabla(visibles);
}

function seRenderizarSelectorAnomalia(anomaliaActual, handlerJs) {
    const actual = anomaliaActual || "";
    const cls = seClasePorAnomalia(actual);
    const opciones = SE_ANOMALIAS_VALIDAS.map(op => {
        const selected = op === actual ? "selected" : "";
        return `<option value="${seEscaparHtml(op)}" ${selected}>${seEscaparHtml(op)}</option>`;
    }).join("");

    return `
        <select class="select-anomalia ${cls}" onchange="${handlerJs}">
            ${opciones}
        </select>
    `;
}

function seRenderizarTabla(filas) {
    const tbody = document.querySelector("#tablaCalculos tbody");
    if (!filas || filas.length === 0) {
        tbody.innerHTML = `<tr><td colspan="14" class="empty-msg">Sin registros que coincidan con el filtro seleccionado.</td></tr>`;
        return;
    }

    tbody.innerHTML = filas.map((f, idx) => {
        const clasesTr = [f.claseFila, seClaseFilaPorAnomalia(f.anomalia)].filter(Boolean).join(" ");
        const yaEnReporte = seReporteMap.has(seNormalizarId(f.deviceId));
        return `
            <tr class="${clasesTr}">
                <td><strong>${idx + 1}</strong></td>
                <td>${seEscaparHtml(f.deviceId)}</td>
                <td>${seEscaparHtml(f.socketId)}</td>
                <td>${seEscaparHtml(f.descripcion)}</td>
                <td><span class="badge ${f.claseBadge}">${seEscaparHtml(f.estadoTexto)}</span></td>
                <td>${seEscaparHtml(f.desfase)}</td>
                <td>${seEscaparHtml(f.fechaOriginal)}</td>
                <td>${seEscaparHtml(f.fechaCorregida)}</td>
                <td>${seEscaparHtml(f.commAddress)}</td>
                <td>${seEscaparHtml(f.subestacion)}</td>
                <td>${seEscaparHtml(f.ip)}</td>
                <td>${seEscaparHtml(f.phone)}</td>
                <td>${seRenderizarSelectorAnomalia(f.anomalia, `seCambiarAnomaliaFila(${f._idxOriginal}, this.value)`)}</td>
                <td>
                    <button class="btn ${yaEnReporte ? "btn-success" : "btn-primary"} btn-sm" type="button" onclick="seEnviarAReporte(${f._idxOriginal})">
                        ${yaEnReporte ? "En reporte" : "Enviar a reporte"}
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function seRenderizarParaReportar() {
    const tbody = document.querySelector("#tablaParaReportar tbody");
    const badge = document.getElementById("contadorReporte");
    const lista = Array.from(seReporteMap.values());

    if (badge) {
        badge.textContent = `${lista.length} ${lista.length === 1 ? "en reporte" : "en reporte"}`;
    }

    if (!tbody) return;

    if (lista.length === 0) {
        tbody.innerHTML = `<tr><td colspan="15" class="empty-msg">Usa <strong>Enviar a reporte</strong> en los resultados para agregar registros SE_ aquí.</td></tr>`;
        return;
    }

    tbody.innerHTML = lista.map((m, idx) => {
        const clsFila = seClaseFilaPorAnomalia(m.anomalia);
        return `
            <tr class="${clsFila}">
                <td><strong>${idx + 1}</strong></td>
                <td>${seEscaparHtml(m.codigo)}</td>
                <td>${seEscaparHtml(m.nombre)}</td>
                <td>${seEscaparHtml(m.medidor)}</td>
                <td>${seEscaparHtml(m.tipo)}</td>
                <td>${seEscaparHtml(m.delegacion)}</td>
                <td>${seEscaparHtml(m.localidad)}</td>
                <td>${seEscaparHtml(m.direccion)}</td>
                <td>${seEscaparHtml(m.subestacion)}</td>
                <td>${seEscaparHtml(m.lastRead)}</td>
                <td>${seEscaparHtml(m.ip)}</td>
                <td>${seEscaparHtml(m.phone)}</td>
                <td>${seEscaparHtml(m.principalRespaldo || "Principal")}</td>
                <td>${seRenderizarSelectorAnomalia(m.anomalia, `seCambiarAnomaliaReporte('${seEscaparAttr(m.medidor)}', this.value)`)}</td>
                <td>
                    <button class="btn btn-danger btn-sm" type="button" onclick="seQuitarDeReporte('${seEscaparAttr(m.medidor)}')">
                        Quitar de reporte
                    </button>
                </td>
            </tr>
        `;
    }).join("");
}

function seLimpiarCajaEntrada() {
    document.getElementById("txtEntrada").value = "";
    seMostrarAviso("Caja de pegado limpia.");
}

function seLimpiarTodo() {
    seSolicitarConfirmacion({
        titulo: "Limpiar todo SE_",
        mensaje: "¿Deseas limpiar los datos pegados, los resultados calculados y la lista Para reportar de SE_?",
        textoConfirmar: "Sí, limpiar todo",
        onConfirm: () => {
            document.getElementById("txtEntrada").value = "";
            document.getElementById("contadorFilas").textContent = "0 filas";
            seUltimasFilasCalculadas = [];
            seFiltrosActivos = new Set(["todos"]);
            seOrdenActual = { campo: null, direccion: "asc" };
            seReporteMap.clear();
            localStorage.removeItem(SE_STORAGE_ULTIMA_TABLA);
            localStorage.removeItem(SE_STORAGE_REPORTE);
            localStorage.removeItem(SE_STORAGE_TEXTO_RAW);
            const input = document.getElementById("filtroCodigos");
            if (input) input.value = "";
            const selAnom = document.getElementById("filtroTipoAnomalia");
            if (selAnom) selAnom.value = "";
            seSincronizarChips();
            seActualizarIndicadoresOrden();
            seRenderizarTabla([]);
            seRenderizarParaReportar();
            seMostrarAviso("Todo limpio.");
        }
    });
}

function seCopiarColumnasCalculadas() {
    const visibles = seObtenerFilasVisibles();
    if (!visibles.length) {
        seMostrarAviso("No hay columnas calculadas para copiar.");
        return;
    }

    const lineas = visibles.map(f =>
        [f.estadoTexto, f.desfase, f.fechaOriginal, f.fechaCorregida, f.commAddress, f.subestacion, f.ip, f.phone || "", f.anomalia || ""].join("\t")
    );

    navigator.clipboard.writeText(lineas.join("\n"))
        .then(() => seMostrarAviso(`Copiadas ${visibles.length} filas listas para Excel.`))
        .catch(() => seMostrarAviso("No se pudo copiar al portapapeles."));
}

function seCopiarParaReportar() {
    const lista = Array.from(seReporteMap.values());
    if (!lista.length) {
        seMostrarAviso("No hay registros en Para reportar.");
        return;
    }

    const lineas = lista.map(m => {
        const ip = (m.ip || "").trim();
        const phone = (m.phone || "").trim();
        const ipPhoneCombinado = ip && phone ? `${ip},${phone}` : (ip || phone);

        return [
            m.codigo,
            m.nombre,
            m.medidor,
            m.tipo,
            m.delegacion,
            m.localidad,
            m.direccion,
            m.subestacion,
            m.lastRead,
            ipPhoneCombinado,
            m.principalRespaldo || "Principal",
            m.anomalia || ""
        ].join("\t");
    });

    navigator.clipboard.writeText(lineas.join("\n"))
        .then(() => seMostrarAviso("Tabla Para reportar SE_ copiada para Excel."))
        .catch(() => seMostrarAviso("No se pudo copiar al portapapeles."));
}

function seEscaparHtml(str) {
    return String(str ?? "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
}

function seEscaparAttr(str) {
    return String(str ?? "").replace(/'/g, "\\'");
}