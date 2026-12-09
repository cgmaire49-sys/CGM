(function () {
    const CEROS_CANALES_POR_MARCA = {
        landys_zmy: ["1", "2", "3", "4"],
        landys_zmx: ["2", "3", "4", "5"],
        metcom: ["1", "2", "3", "4", "5", "6", "7", "8", "9", "10"]
    };

    function parsearDatetimeLocal(valorIso) {
        const m = String(valorIso ?? "").trim().match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})/);
        if (!m) return null;
        const dt = new Date(
            Number(m[1]),
            Number(m[2]) - 1,
            Number(m[3]),
            Number(m[4]),
            Number(m[5]),
            0
        );
        return isNaN(dt.getTime()) ? null : dt;
    }

    function toDatetimeLocalStr(fecha) {
        const pad = n => String(n).padStart(2, "0");
        return `${fecha.getFullYear()}-${pad(fecha.getMonth() + 1)}-${pad(fecha.getDate())}T${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
    }

    function formatearFechaHora(fecha) {
        const pad = n => String(n).padStart(2, "0");
        return `${pad(fecha.getDate())}/${pad(fecha.getMonth() + 1)}/${fecha.getFullYear()} ${pad(fecha.getHours())}:${pad(fecha.getMinutes())}`;
    }

    function escaparHtml(str) {
        return String(str ?? "")
            .replace(/&/g, "&amp;")
            .replace(/</g, "&lt;")
            .replace(/>/g, "&gt;")
            .replace(/"/g, "&quot;");
    }

    function notificar(mensaje) {
        if (typeof window.prfMostrarAviso === "function") {
            window.prfMostrarAviso(mensaje);
        }
    }

    window.cerosInicializarRangoDefecto = function () {
        const inpInicio = document.getElementById("prfCorrerFechaInicio");
        const inpFin = document.getElementById("prfCorrerFechaFin");
        const ahora = new Date();
        ahora.setSeconds(0, 0);

        if (inpInicio && !inpInicio.value) {
            const inicio = new Date(ahora.getTime() - 60 * 60 * 1000);
            inpInicio.value = toDatetimeLocalStr(inicio);
        }
        if (inpFin && !inpFin.value) {
            inpFin.value = toDatetimeLocalStr(ahora);
        }
    };

    window.cerosSanitizarNoins = function (valor) {
        const soloNumeros = String(valor ?? "").replace(/\D+/g, "");
        const input = document.getElementById("prfCorrerNoins");
        if (input && input.value !== soloNumeros) {
            input.value = soloNumeros;
        }
        window.cerosActualizarVista();
    };

    window.cerosConstruirCsv = function () {
        const marcaKey = document.getElementById("prfCorrerMarca")?.value || "landys_zmx";
        const canales = CEROS_CANALES_POR_MARCA[marcaKey] || CEROS_CANALES_POR_MARCA.landys_zmx;
        const noins = (document.getElementById("prfCorrerNoins")?.value || "").replace(/\D+/g, "").trim();

        let intervalo = parseInt(document.getElementById("prfCorrerIntervalo")?.value || "15", 10);
        if (!Number.isFinite(intervalo) || intervalo < 1) intervalo = 15;

        const fechaIni = parsearDatetimeLocal(document.getElementById("prfCorrerFechaInicio")?.value || "");
        const fechaFin = parsearDatetimeLocal(document.getElementById("prfCorrerFechaFin")?.value || "");

        const encabezadoCols = ["NOINS", "DATETIME", "NOINTERVALS", "FLAG", "NUM_LOG", ...canales];
        const cerosCanales = canales.map(() => "0");
        const filasCols = [];

        if (fechaIni && fechaFin && fechaIni.getTime() <= fechaFin.getTime()) {
            const pasoMs = intervalo * 60 * 1000;
            const maxFilas = 1000000;
            let actual = new Date(fechaIni.getTime());

            while (actual.getTime() <= fechaFin.getTime() && filasCols.length < maxFilas) {
                filasCols.push([
                    noins,
                    formatearFechaHora(actual),
                    String(intervalo),
                    "0",
                    "1",
                    ...cerosCanales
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
    };

    window.cerosActualizarVista = function () {
        const trHead = document.getElementById("prfCabeceraCorrer");
        const tbody = document.getElementById("prfCuerpoCorrer");
        const pill = document.getElementById("prfContadorCeros");
        if (!trHead || !tbody) return;

        const { encabezadoCols, filasCols, fechaIni, fechaFin } = window.cerosConstruirCsv();
        trHead.innerHTML = encabezadoCols.map(col => `<th>${escaparHtml(col)}</th>`).join("");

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
            .map(filaCols => `<tr>${filaCols.map(val => `<td>${escaparHtml(val)}</td>`).join("")}</tr>`)
            .join("");
    };

    window.cerosDescargarCsv = function () {
        const { noins, filasCols, fechaIni, fechaFin, textoCsv } = window.cerosConstruirCsv();

        if (!fechaIni || !fechaFin) {
            notificar("Selecciona fecha/hora de inicio y fin.");
            return;
        }
        if (fechaIni.getTime() > fechaFin.getTime()) {
            notificar("La fecha/hora de inicio debe ser menor o igual a la de fin.");
            return;
        }
        if (filasCols.length === 0) {
            notificar("No hay filas para descargar en ese rango.");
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

        notificar(`Descargado ${nombreArchivo} (${filasCols.length} filas en 0).`);
    };

    window.addEventListener("DOMContentLoaded", () => {
        window.cerosInicializarRangoDefecto();
        window.cerosActualizarVista();
    });
})();
