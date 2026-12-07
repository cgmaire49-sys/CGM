(function () {
    const STORAGE_KEY = "cgm_sidebar_collapsed";

    function buildSidebar(currentPath) {
        const rootPrefix = currentPath === "index.html" ? "./" : "../";
        const pagesPrefix = currentPath === "index.html" ? "pages/" : "./";
        const links = [
            { key: "index", label: "Inicio", icon: "⌂", href: rootPrefix + "index.html" },
            { key: "reporte_mañana", label: "Reporte diario", icon: "▥", href: pagesPrefix + "reporte_nrp.html" },
            { key: "limpiador_csv", label: "Corrector CSV", icon: "⇄", href: pagesPrefix + "limpiador_csv.html" },
            { key: "intervalos", label: "Intervalos CSV", icon: "◷", href: pagesPrefix + "intervalos.html" },
            { key: "generador_prf", label: "Generador PRF", icon: "▤", href: pagesPrefix + "generador_prf.html" }
        ];

        const aside = document.createElement("aside");
        aside.className = "shared-sidebar";
        aside.innerHTML = `
            <div class="shared-sidebar__header">
                <div class="shared-sidebar__brand">
                    <span class="shared-sidebar__mark">CGM</span>
                    <span class="shared-sidebar__title">Herramientas</span>
                </div>
                <button class="shared-sidebar__toggle" type="button" aria-label="Cerrar menú" title="Cerrar menú">
                    <span aria-hidden="true">‹</span>
                </button>
            </div>
            <nav class="shared-sidebar__nav" aria-label="Navegación principal">
                ${links.map(link => `
                    <a class="shared-sidebar__link" data-page="${link.key}" data-tooltip="${link.label}" title="${link.label}" href="${link.href}">
                        <span class="shared-sidebar__icon" aria-hidden="true">${link.icon}</span>
                        <span class="shared-sidebar__label">${link.label}</span>
                    </a>
                `).join("")}
            </nav>
        `;

        const overlay = document.createElement("button");
        overlay.type = "button";
        overlay.className = "shared-sidebar__overlay";
        overlay.setAttribute("aria-label", "Cerrar menú lateral");

        document.body.prepend(aside);
        document.body.append(overlay);
        document.body.classList.add("sidebar-layout");

        let fileName = currentPath.toLowerCase();
        try {
            fileName = decodeURIComponent(fileName);
        } catch (e) {
            // Conserva el nombre recibido si la ruta no es URI válida.
        }

        let active = "index";
        if (
            fileName.includes("reporte_nrp") ||
            (fileName.includes("reporte") && fileName.includes("mañana")) ||
            fileName.includes("reporte_ma") ||
            fileName.includes("reporte_se") ||
            fileName.includes("reporte")
        ) {
            active = "reporte_mañana";
        }
        if (fileName.includes("limpiador_csv")) active = "limpiador_csv";
        if (fileName.includes("intervalos")) active = "intervalos";
        if (fileName.includes("generador_prf")) active = "generador_prf";
        aside.querySelector(`[data-page="${active}"]`)?.classList.add("active");

        const isSmallScreen = () => window.matchMedia("(max-width: 760px)").matches;
        const getStoredCollapsed = () => localStorage.getItem(STORAGE_KEY) === "true";

        function actualizarTooltips(collapsed) {
            aside.querySelectorAll(".shared-sidebar__link").forEach(a => {
                const label = a.getAttribute("data-tooltip") || "";
                if (collapsed) {
                    a.setAttribute("title", label);
                } else {
                    a.removeAttribute("title");
                }
            });
        }

        function setCollapsed(collapsed, persist = true) {
            document.body.classList.toggle("sidebar-collapsed", collapsed && !isSmallScreen());
            document.body.classList.toggle("sidebar-open", !collapsed && isSmallScreen());
            aside.classList.toggle("collapsed", collapsed && !isSmallScreen());
            overlay.classList.toggle("visible", !collapsed && isSmallScreen());
            actualizarTooltips(collapsed);
            const toggle = aside.querySelector(".shared-sidebar__toggle");
            toggle.setAttribute("aria-expanded", String(!collapsed));
            toggle.setAttribute("aria-label", collapsed ? "Abrir menú" : "Cerrar menú");
            toggle.title = collapsed ? "Abrir menú" : "Cerrar menú";
            toggle.querySelector("span").textContent = collapsed ? "›" : "‹";
            if (persist) localStorage.setItem(STORAGE_KEY, String(collapsed));
        }

        const initialCollapsed = isSmallScreen() ? true : getStoredCollapsed();
        setCollapsed(initialCollapsed, false);

        aside.querySelector(".shared-sidebar__toggle").addEventListener("click", () => {
            if (isSmallScreen()) {
                setCollapsed(document.body.classList.contains("sidebar-open"));
            } else {
                setCollapsed(!document.body.classList.contains("sidebar-collapsed"));
            }
        });
        overlay.addEventListener("click", () => setCollapsed(true));

        window.addEventListener("resize", () => {
            if (isSmallScreen()) setCollapsed(true, false);
            else {
                document.body.classList.remove("sidebar-open");
                aside.classList.remove("collapsed");
                overlay.classList.remove("visible");
                setCollapsed(getStoredCollapsed(), false);
            }
        });
    }

    document.addEventListener("DOMContentLoaded", () => {
        const path = location.pathname.split("/").pop() || "index.html";
        buildSidebar(path);
    });
})();