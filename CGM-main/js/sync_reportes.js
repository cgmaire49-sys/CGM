(function () {
    const CANAL_NOMBRE = "aire_canal_reportes_v1";
    const CLAVE_PULSO = "aire_pulso_reportes_v1";
    const canal = typeof BroadcastChannel !== "undefined" ? new BroadcastChannel(CANAL_NOMBRE) : null;

    window.notificarCambioReporte = function (origen, detalle = "") {
        const payload = {
            origen,
            detalle,
            ts: Date.now()
        };
        if (canal) {
            canal.postMessage(payload);
        }
        try {
            localStorage.setItem(CLAVE_PULSO, JSON.stringify(payload));
        } catch (_) {}
    };

    function manejarMensajeExterno(data) {
        if (!data || !data.origen || Date.now() - data.ts > 5000) return;
        const vistaActual = document.body.dataset.reporteVista || "";
        if (vistaActual && data.origen !== vistaActual && typeof mostrarAviso === "function") {
            const etiquetaOrigen = data.origen === "SE" ? "Reporte SE_" : "Reporte NRP";
            mostrarAviso(data.detalle ? `${etiquetaOrigen}: ${data.detalle}` : `Actualización en ${etiquetaOrigen}`);
        }
    }

    if (canal) {
        canal.onmessage = (event) => manejarMensajeExterno(event.data);
    }

    window.addEventListener("storage", (event) => {
        if (event.key === CLAVE_PULSO && event.newValue) {
            try {
                manejarMensajeExterno(JSON.parse(event.newValue));
            } catch (_) {}
        }
    });
})();