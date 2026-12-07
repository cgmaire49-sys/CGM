const NRP_EXEC_CACHE_KEY = "cgm_base_ejecutivos_2026_v1";
const NRP_EXEC_NOMBRE_KEY = "cgm_base_ejecutivos_2026_nombre_v1";

let nrpEjecutivosMap = new Map();
let nrpNombreBaseEjecutivos = "";
let nrpMetaFilasExtra = new Map(); // idxOriginal -> { address1, address3, city, nic, esInterior, esReporte }

const NRP_SIGLAS_ADDRESS3 = {
    INTERIOR: "INTERIOR",
    MAG: "Magdalena",
    GUA: "Guajira",
    ATLN: "Atlántico Norte",
    ATLS: "Atlántico Sur"
};

function nrpClaveFrtExacta(valor) {
    const match = String(valor ?? "").match(/\bfrt[-_\s]*0*(\d+)\b/i);
    if (!match) return "";
    return `frt${match[1].padStart(5, "0")}`;
}

function nrpActualizarTextoBaseEjecutivos() {
    const el = document.getElementById("nrpEstadoBaseEjecutivos");
    if (!el) return;

    if (nrpEjecutivosMap.size > 0) {
        const nom = nrpNombreBaseEjecutivos || "BASE DE DATOS EJECUTIVOS 2026";
        el.textContent = `Ejecutivos (${nom}): ${nrpEjecutivosMap.size} registros por FRT cargados`;
    } else {
        el.textContent = "Ejecutivos (BASE DE DATOS EJECUTIVOS 2026): sin cargar";
    }
}

function nrpRestaurarEjecutivosGuardados() {
    try {
        const raw = localStorage.getItem(NRP_EXEC_CACHE_KEY);
        const nom = localStorage.getItem(NRP_EXEC_NOMBRE_KEY);
        if (raw) {
            nrpEjecutivosMap = new Map(JSON.parse(raw));
            nrpNombreBaseEjecutivos = nom || "BASE DE DATOS EJECUTIVOS 2026";
        }
    } catch (_) {
        nrpEjecutivosMap = new Map();
    }
    nrpActualizarTextoBaseEjecutivos();
}

async function nrpCargarBaseEjecutivosManual(inputEl) {
    const archivo = inputEl && inputEl.files ? inputEl.files[0] : null;
    if (!archivo) return;

    if (typeof XLSX === "undefined") {
        nrpMostrarAviso("No se cargó la librería XLSX.");
        return;
    }

    try {
        const buffer = await archivo.arrayBuffer();
        const libro = XLSX.read(buffer, { type: "array" });
        const hoja = libro.Sheets["NRP"] || libro.Sheets[libro.SheetNames[0]];
        const filas = XLSX.utils.sheet_to_json(hoja, { defval: "" });

        const mapa = new Map();
        for (const row of filas) {
            const codSic = String(row[" COD SIC"] ?? row["COD SIC"] ?? row["Frt"] ?? "").trim();
            const key = nrpClaveFrtExacta(codSic);
            if (!key) continue;

            mapa.set(key, {
                codSic,
                ejecutivo: String(row["Ejecutivo"] ?? "No asignado").trim(),
                cliente: String(row["CLIENTE"] ?? "—").trim()
            });
        }

        nrpEjecutivosMap = mapa;
        nrpNombreBaseEjecutivos = archivo.name;

        localStorage.setItem(NRP_EXEC_CACHE_KEY, JSON.stringify(Array.from(nrpEjecutivosMap.entries())));
        localStorage.setItem(NRP_EXEC_NOMBRE_KEY, nrpNombreBaseEjecutivos);

        nrpActualizarTextoBaseEjecutivos();
        nrpAplicarFiltrosYOrden();
        nrpMostrarAviso(`Cargados ${nrpEjecutivosMap.size} registros de ejecutivos desde ${archivo.name}.`);
    } catch (err) {
        console.error(err);
        nrpMostrarAviso("Error al leer el Excel de ejecutivos.");
    } finally {
        inputEl.value = "";
    }
}

function nrpDividirFilaEnColumnas(linea) {
    if (!linea) return [];
    if (linea.includes("\t")) {
        return linea.split("\t").map(c => c.replace(/[\u00a0\u202f]/g, " ").trim());
    }
    return linea.split(/\s{2,}/).map(c => c.replace(/[\u00a0\u202f]/g, " ").trim());
}

function nrpFormatearAddress3(rawAddr3) {
    const limpio = String(rawAddr3 ?? "").trim();
    if (!limpio) return "";
    const upper = limpio.toUpperCase();
    for (const [sigla, etiqueta] of Object.entries(NRP_SIGLAS_ADDRESS3)) {
        if (upper === sigla || upper.includes(sigla)) {
            return etiqueta;
        }
    }
    return limpio;
}

function nrpExtraerDatosExtraFila(fila, idxOriginal) {
    const raw = document.getElementById("txtEntrada")?.value || "";
    const lineas = typeof nrpReconstruirFilasDesdeTexto === "function"
        ? nrpReconstruirFilasDesdeTexto(raw)
        : raw.split(/\r?\n/).filter(l => l.trim());

    const idBuscado = String(fila.deviceId ?? "").trim();
    const lineaCorrespondiente = lineas.find(l => {
        const primerCol = l.split("\t")[0]?.replace(/[\u00a0\u202f]/g, " ").trim();
        return primerCol === idBuscado;
    }) || lineas[idxOriginal - 1] || "";

    const cols = nrpDividirFilaEnColumnas(lineaCorrespondiente);

    // Columnas NRP:
    // 0: Device ID | 1: Account No | 2: Socket ID | 3: Description | 4: Last load profile date
    // 5: Phone / IP Address | 6: Device Type | 7: State | 8: City | ... | 15: Address 1 | 16: Address 2 | 17: Address 3
    let rawAddress1 = cols[15] ?? "";
    let rawAddress3 = cols[17] ?? "";
    const rawSocketId = cols[2] ?? "";
    const rawCity = cols[8] || fila.city || "";

    if (!rawAddress1 && cols.length >= 15) {
        const cola = cols.slice(14);
        const idxRep = cola.findIndex(c => /\breporte\b/i.test(c));
        if (idxRep >= 0) {
            rawAddress1 = cola[idxRep];
            if (!rawAddress3 && cola[idxRep + 2]) {
                rawAddress3 = cola[idxRep + 2];
            }
        }
    }

    if (!rawAddress1) {
        rawAddress1 = cols.slice(12).find(c => /\breporte\b/i.test(c)) || "";
    }

    if (!rawAddress3) {
        rawAddress3 = cols.slice(12).find(c => /\b(interior|atln|atls|mag|gua|bol|cesar|sucre)\b/i.test(c)) || "";
    }

    const address1 = String(rawAddress1 || "").trim();
    const address3 = nrpFormatearAddress3(rawAddress3);
    const esReporte = /\breporte\b/i.test(address1);
    const esInterior = /\binterior\b/i.test(String(rawAddress3 || "")) || address3.toUpperCase() === "INTERIOR";

    return {
        address1,
        address3,
        city: String(rawCity || "").trim(),
        nic: String(rawSocketId || "").trim(),
        esInterior,
        esReporte
    };
}

function nrpRefrescarMetaFilas() {
    nrpMetaFilasExtra.clear();
    for (const f of (nrpUltimasFilasCalculadas || [])) {
        nrpMetaFilasExtra.set(f._idxOriginal, nrpExtraerDatosExtraFila(f, f._idxOriginal));
    }
}

function nrpObtenerMeta(fila) {
    if (!nrpMetaFilasExtra.has(fila._idxOriginal)) {
        nrpMetaFilasExtra.set(fila._idxOriginal, nrpExtraerDatosExtraFila(fila, fila._idxOriginal));
    }
    return nrpMetaFilasExtra.get(fila._idxOriginal);
}

function nrpObtenerEjecutivoDeFila(fila) {
    const key = nrpClaveFrtExacta(fila.accountNo) || nrpClaveFrtExacta(fila.descripcion);
    if (!key) {
        return { ejecutivo: "Sin FRT", cliente: "—" };
    }
    return nrpEjecutivosMap.get(key) || {
        ejecutivo: "No encontrado en base",
        cliente: "—"
    };
}

function nrpObtenerDireccionDeFila(fila) {
    if (typeof nrpBuscarDireccionPorFrt === "function") {
        const dir = nrpBuscarDireccionPorFrt(fila.accountNo, fila.descripcion);
        if (dir) return dir;
    }
    if (typeof nrpDireccionesPorFrt !== "undefined" && nrpDireccionesPorFrt.size === 0) {
        return "Padrón de direcciones sin cargar";
    }
    return "No encontrada en padrón";
}

function nrpActualizarBannerInteriorNrp() {
    const banner = document.getElementById("nrpBannerInterior");
    if (!banner) return;

    const totalInterior = (nrpUltimasFilasCalculadas || []).filter(f => nrpObtenerMeta(f).esInterior).length;
    if (totalInterior > 0) {
        banner.textContent = `Hay ${totalInterior} Del INTERIOR`;
        banner.hidden = false;
    } else {
        banner.textContent = "";
        banner.hidden = true;
    }
}

function nrpAbrirInfoPunto(idxOriginal) {
    const fila = (nrpUltimasFilasCalculadas || []).find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    const meta = nrpObtenerMeta(fila);
    const execInfo = nrpObtenerEjecutivoDeFila(fila);
    const direccion = nrpObtenerDireccionDeFila(fila);
    const modal = document.getElementById("nrpModalInfoPunto");
    const badge = document.getElementById("nrpInfoBadge");
    const titulo = document.getElementById("nrpInfoTitulo");
    const cuerpo = document.getElementById("nrpInfoCuerpo");

    if (!modal || !titulo || !cuerpo) return;

    if (badge) {
        const textoBadge = meta.address3 || (meta.esInterior ? "INTERIOR" : "Sin Address 3");
        badge.textContent = textoBadge;
        badge.classList.toggle("is-interior", Boolean(meta.esInterior));
    }

    const frtTexto = fila.accountNo || fila.descripcion || "—";
    titulo.textContent = `Punto ${frtTexto}`;

    const estadoReporteHtml = meta.esReporte
        ? `<span class="nrp-pill-ok">${nrpEscaparHtml(meta.address1 || "REPORTE")}</span>`
        : `<span class="nrp-pill-warn">No es de reporte</span>`;

    cuerpo.innerHTML = `
        <div class="nrp-info-section">
            <div class="nrp-info-section-title">Identificación y ubicación</div>
            <div class="nrp-info-row"><span>FRT / Account No</span><span>${nrpEscaparHtml(frtTexto)}</span></div>
            <div class="nrp-info-row"><span>NIC (Socket ID)</span><span>${nrpEscaparHtml(meta.nic || "—")}</span></div>
            <div class="nrp-info-row"><span>City</span><span>${nrpEscaparHtml(meta.city || "—")}</span></div>
            <div class="nrp-info-row"><span>Address 1</span>${estadoReporteHtml}</div>
            <div class="nrp-info-row"><span>Dirección</span><span>${nrpEscaparHtml(direccion)}</span></div>
        </div>
        <div class="nrp-info-section">
            <div class="nrp-info-section-title">Ejecutivo asignado</div>
            <div class="nrp-info-row"><span>Ejecutivo</span><span>${nrpEscaparHtml(execInfo.ejecutivo)}</span></div>
            <div class="nrp-info-row"><span>Cliente</span><span>${nrpEscaparHtml(execInfo.cliente)}</span></div>
        </div>
    `;

    modal.hidden = false;
}

function nrpCerrarInfoPunto() {
    const modal = document.getElementById("nrpModalInfoPunto");
    if (modal) modal.hidden = true;
}

const _nrpEnviarOriginal = window.nrpEnviarAReporte;
window.nrpEnviarAReporte = function (idxOriginal) {
    const fila = (nrpUltimasFilasCalculadas || []).find(f => f._idxOriginal === idxOriginal);
    if (!fila) return;

    const meta = nrpObtenerMeta(fila);
    if (!meta.esReporte) {
        nrpSolicitarConfirmacion({
            titulo: "No es de reporte",
            mensaje: `El punto ${fila.accountNo || fila.deviceId} no tiene la etiqueta REPORTE en Address 1. ¿Estás seguro de enviarlo a reporte?`,
            textoConfirmar: "Sí, enviar",
            onConfirm: () => _nrpEnviarOriginal(idxOriginal)
        });
        return;
    }

    _nrpEnviarOriginal(idxOriginal);
};

const _nrpProcesarOriginal = window.nrpProcesarDatos;
window.nrpProcesarDatos = function () {
    _nrpProcesarOriginal();
    nrpRefrescarMetaFilas();
    nrpAplicarFiltrosYOrden();
};

const _nrpRenderTablaOriginal = window.nrpRenderizarTabla;
window.nrpRenderizarTabla = function (filas) {
    nrpActualizarBannerInteriorNrp();
    const tbody = document.querySelector("#tablaCalculos tbody");
    if (!tbody) return;

    if (!filas || filas.length === 0) {
        _nrpRenderTablaOriginal(filas);
        return;
    }

    tbody.innerHTML = filas.map((f, idx) => {
        const clasesTr = [f.claseFila, nrpClaseFilaPorAnomalia(f.anomalia)].filter(Boolean).join(" ");
        const yaEnReporte = nrpReporteMap.has(nrpNormalizarId(f.deviceId));
        const meta = nrpObtenerMeta(f);

        const avisoEncima = !meta.esReporte
            ? `<div class="nrp-aviso-no-reporte">No es de reporte</div>`
            : "";

        return `
            <tr class="${clasesTr}">
                <td><strong>${idx + 1}</strong></td>
                <td>${nrpEscaparHtml(f.deviceId)}</td>
                <td>${nrpEscaparHtml(f.accountNo)}</td>
                <td>${avisoEncima}<div>${nrpEscaparHtml(f.descripcion)}</div></td>
                <td><span class="badge ${f.claseBadge}">${nrpEscaparHtml(f.estadoTexto)}</span></td>
                <td>${nrpEscaparHtml(f.desfase)}</td>
                <td>${nrpEscaparHtml(f.fechaOriginal)}</td>
                <td>${nrpEscaparHtml(f.fechaCorregida)}</td>
                <td>${nrpEscaparHtml(f.ip)}</td>
                <td>${nrpEscaparHtml(f.phone)}</td>
                <td>${nrpRenderizarSelectorAnomalia(f.anomalia, `nrpCambiarAnomaliaFila(${f._idxOriginal}, this.value)`)}</td>
                <td>
                    <div class="nrp-celda-acciones">
                        <button
                            type="button"
                            class="nrp-btn-info ${meta.esInterior ? "is-interior" : ""}"
                            title="${meta.esInterior ? "Del interior - Ver información" : "Ver información del punto"}"
                            onclick="nrpAbrirInfoPunto(${f._idxOriginal})"
                        >i</button>
                        <button class="btn ${yaEnReporte ? "btn-success" : "btn-primary"} btn-sm" type="button" onclick="nrpEnviarAReporte(${f._idxOriginal})">
                            ${yaEnReporte ? "En reporte" : "Enviar a reporte"}
                        </button>
                    </div>
                </td>
            </tr>
        `;
    }).join("");
};

document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
        nrpCerrarInfoPunto();
    }
});

window.addEventListener("DOMContentLoaded", () => {
    const modalInfo = document.getElementById("nrpModalInfoPunto");
    if (modalInfo) {
        modalInfo.hidden = true;
        modalInfo.addEventListener("click", (e) => {
            if (e.target === modalInfo) {
                nrpCerrarInfoPunto();
            }
        });
    }

    nrpRestaurarEjecutivosGuardados();
    nrpRefrescarMetaFilas();
    nrpActualizarBannerInteriorNrp();
    if (Array.isArray(nrpUltimasFilasCalculadas) && nrpUltimasFilasCalculadas.length > 0) {
        nrpAplicarFiltrosYOrden();
    }
});
