/* ==========================================================================
   Ranjeet Kumbhar — Portfolio JavaScript Functionality
   ========================================================================== */

document.addEventListener('DOMContentLoaded', () => {

    const progressBar = document.getElementById('progressBar');
    const backToTop = document.getElementById('backToTop');
    const navItems = [...document.querySelectorAll('.top-nav-item[href^="#"]')];
    const sectionLinks = navItems.map(link => ({
        link,
        section: document.getElementById(link.hash.slice(1))
    })).filter(({ section }) => section);
    let currentLink = navItems.find(link => link.classList.contains('active'));
    let scrollFrame;

    function updateScrollUI() {
        scrollFrame = undefined;
        const { scrollY, innerHeight } = window;
        const maxScroll = document.documentElement.scrollHeight - innerHeight;
        const progress = maxScroll > 0 ? Math.min(1, Math.max(0, scrollY / maxScroll)) : 0;
        const atBottom = progress >= 0.999;
        const currentSection = atBottom
            ? sectionLinks.at(-1)
            : sectionLinks.findLast(({ section }) => section.getBoundingClientRect().top <= 110);
        const nextLink = currentSection?.link ?? sectionLinks[0]?.link;

        if (progressBar) progressBar.style.transform = `scaleX(${progress})`;
        backToTop?.classList.toggle('visible', scrollY > 600);

        if (nextLink && nextLink !== currentLink) {
            currentLink?.classList.remove('active');
            currentLink?.removeAttribute('aria-current');
            nextLink.classList.add('active');
            nextLink.setAttribute('aria-current', 'location');
            currentLink = nextLink;
        }
    }

    function scheduleScrollUpdate() {
        if (scrollFrame === undefined) scrollFrame = requestAnimationFrame(updateScrollUI);
    }

    window.addEventListener('scroll', scheduleScrollUpdate, { passive: true });
    window.addEventListener('resize', scheduleScrollUpdate);
    window.addEventListener('load', scheduleScrollUpdate);
    scheduleScrollUpdate();

    backToTop?.addEventListener('click', () => window.scrollTo({ top: 0 }));

    const menuToggle = document.getElementById('menuToggle');
    const sidebar = document.getElementById('sidebar');
    const overlay = document.getElementById('sidebarOverlay');
    const mobileMenu = window.matchMedia('(max-width: 991px)');

    if (menuToggle && sidebar) {
        function setSidebarOpen(open, restoreFocus = false) {
            const focusInSidebar = sidebar.contains(document.activeElement);
            if (mobileMenu.matches && !open && (restoreFocus || focusInSidebar)) {
                menuToggle.focus();
            }
            sidebar.classList.toggle('active', open);
            overlay?.classList.toggle('active', open);
            sidebar.inert = mobileMenu.matches && !open;
            menuToggle.setAttribute('aria-expanded', String(open));
            document.body.classList.toggle('sidebar-open', open);
        }

        menuToggle.addEventListener('click', () => {
            setSidebarOpen(!sidebar.classList.contains('active'));
        });
        sidebar.querySelectorAll('a').forEach(link => {
            link.addEventListener('click', () => {
                if (mobileMenu.matches) setSidebarOpen(false);
            });
        });
        overlay?.addEventListener('click', () => setSidebarOpen(false, true));
        document.addEventListener('keydown', event => {
            if (event.key === 'Escape' && sidebar.classList.contains('active')) {
                setSidebarOpen(false, true);
            }
        });
        document.addEventListener('focusin', event => {
            if (sidebar.classList.contains('active') &&
                event.target !== menuToggle && !sidebar.contains(event.target)) {
                setSidebarOpen(false);
            }
        });
        mobileMenu.addEventListener('change', () => setSidebarOpen(false));
        setSidebarOpen(false);
    }

    // Research category filtering
    const filterBtns = document.querySelectorAll('.filter-btn');
    const researchItems = document.querySelectorAll('.research-item');

    filterBtns.forEach(btn => {
        btn.addEventListener('click', () => {
            filterBtns.forEach(b => {
                b.classList.remove('active');
                b.setAttribute('aria-pressed', 'false');
            });
            btn.classList.add('active');
            btn.setAttribute('aria-pressed', 'true');

            const filterValue = btn.getAttribute('data-filter');

            researchItems.forEach(item => {
                item.hidden = filterValue !== 'all' && item.dataset.category !== filterValue;
            });
        });
    });

    // Copy publication links
    const copyBtns = document.querySelectorAll('.copy-citation-btn');
    const toast = document.getElementById('toast');

    let toastTimer;

    function showToast(message) {
        if (!toast) return;
        toast.textContent = message;
        toast.classList.add('show');
        clearTimeout(toastTimer);
        toastTimer = setTimeout(() => {
            toast.classList.remove('show');
        }, 3000);
    }

    copyBtns.forEach(btn => {
        btn.addEventListener('click', async () => {
            if (!btn.dataset.citation) return;
            try {
                await navigator.clipboard.writeText(btn.dataset.citation);
                showToast('Link copied to clipboard');
            } catch {
                showToast('Could not copy. Open the publication to copy its link.');
            }
        });
    });

    // Thesis charts
    // Values grounded in thesis Tables 6.2, 6.3, 6.5, 6.7, 6.8.
    const rmseChartSts = document.getElementById('rmseChartSts');
    const rmseChartGait = document.getElementById('rmseChartGait');
    if (rmseChartSts || rmseChartGait) {
        const NS = 'http://www.w3.org/2000/svg';

        const rmseData = {
            sts: { max: 0.2, unit: '°', fix: 3, tickFix: 2, rows: [['PID', 0.196], ['LQR', 0.152], ['SMC', 0.136], ['MFAC', 0.171], ['Proposed', 0.078]] },
            gait: { max: 1.5, unit: '°', fix: 3, tickFix: 1, rows: [['PID', 1.394], ['LQR', 0.895], ['SMC', 0.560], ['MFAC', 0.877], ['Proposed', 0.315]] }
        };

        function el(name, attrs) {
            const node = document.createElementNS(NS, name);
            for (const key in attrs) node.setAttribute(key, attrs[key]);
            return node;
        }

        function showTip(tip, e, text) {
            if (!tip) return;
            const wrap = tip.parentElement;
            tip.textContent = text;
            tip.hidden = false;
            if (e && wrap) {
                const r = wrap.getBoundingClientRect();
                tip.style.left = `${e.clientX - r.left + 14}px`;
                tip.style.top = `${e.clientY - r.top - 12}px`;
            } else {
                tip.style.left = '50%';
                tip.style.top = '0';
            }
        }

        function hideTip(tip) {
            if (tip) tip.hidden = true;
        }

        // Single-series horizontal bars with gridlines + value labels.
        function renderBars(svg, rows, opts) {
            const W = 640, labelW = 96, padR = 64, padT = 8, rowH = 38;
            const H = padT * 2 + rows.length * rowH + 12;
            const plotW = W - labelW - padR;
            svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
            const description = el('desc', { id: `${svg.id}-values` });
            description.textContent = rows.map(([label, value]) =>
                `${label}: ${value.toFixed(opts.fix)}${opts.unit}`
            ).join(', ');
            svg.setAttribute('aria-describedby', description.id);
            svg.replaceChildren(description);

            rows.forEach((_, i) => {
                const y = padT + i * rowH;
                svg.appendChild(el('rect', {
                    x: labelW, y: y + 7, width: plotW, height: rowH - 14, rx: 4,
                    class: 'chart-track'
                }));
            });

            [0, opts.max / 2, opts.max].forEach((t) => {
                const x = labelW + (t / opts.max) * plotW;
                svg.appendChild(el('line', { x1: x, y1: padT, x2: x, y2: H - padT - 12, class: 'chart-grid' }));
                const tick = el('text', { x: x, y: H - 2, 'text-anchor': 'middle', class: 'chart-tick' });
                tick.textContent = t.toFixed(opts.tickFix) + opts.unit;
                svg.appendChild(tick);
            });

            rows.forEach(([label, value], i) => {
                const y = padT + i * rowH;
                const name = el('text', { x: labelW - 10, y: y + rowH / 2 + 4, 'text-anchor': 'end', class: 'chart-label' });
                name.textContent = label;
                svg.appendChild(name);

                const targetW = Math.max(2, (value / opts.max) * plotW);
                const bar = el('rect', {
                    x: labelW, y: y + 7, width: targetW.toFixed(1), height: rowH - 14, rx: 4,
                    class: 'chart-bar' + (label === opts.highlight ? ' best' : '')
                });
                const title = document.createElementNS(NS, 'title');
                title.textContent = `${label}: ${value.toFixed(opts.fix)}${opts.unit}`;
                bar.appendChild(title);
                svg.appendChild(bar);

                const val = el('text', { x: labelW + targetW + 8, y: y + rowH / 2 + 4, class: 'chart-value' });
                val.textContent = value.toFixed(opts.fix) + opts.unit;
                svg.appendChild(val);

                if (opts.tooltip) {
                    bar.setAttribute('tabindex', '0');
                    const tip = svg.parentElement ? svg.parentElement.querySelector('.chart-tooltip') : null;
                    const tipText = `${label}: ${value.toFixed(opts.fix)}${opts.unit}`;
                    bar.addEventListener('mouseenter', (e) => showTip(tip, e, tipText));
                    bar.addEventListener('mousemove', (e) => showTip(tip, e, tipText));
                    bar.addEventListener('mouseleave', () => hideTip(tip));
                    bar.addEventListener('focus', () => showTip(tip, null, tipText));
                    bar.addEventListener('blur', () => hideTip(tip));
                }

            });
        }

        function renderRmse(svg, key) {
            const d = rmseData[key] || rmseData.sts;
            renderBars(svg, d.rows, {
                max: d.max, unit: d.unit, fix: d.fix, tickFix: d.tickFix,
                highlight: 'Proposed', tooltip: true
            });
        }

        if (rmseChartSts) renderRmse(rmseChartSts, 'sts');
        if (rmseChartGait) renderRmse(rmseChartGait, 'gait');

        // RL contribution chart (Table 6.3).
        const td3Chart = document.getElementById('td3Chart');
        if (td3Chart) {
            renderBars(td3Chart, [['Hip', 35], ['Knee', 33], ['Ankle', 79]], {
                max: 100, unit: '%', fix: 0, tickFix: 0, highlight: 'Ankle'
            });
        }

        // RL contribution for walking gait, both legs (Tables 6.7-6.8 RMSE).
        const td3ChartGait = document.getElementById('td3ChartGait');
        if (td3ChartGait) {
            renderBars(td3ChartGait, [
                ['Hip rot · R', 45.3], ['Hip rot · L', 52.3],
                ['Hip flex · R', 72.3], ['Hip flex · L', 74.3],
                ['Knee · R', 54.4], ['Knee · L', 68.6],
                ['Ankle · R', 70.1], ['Ankle · L', 67.8]
            ], {
                max: 100, unit: '%', fix: 1, tickFix: 0, highlight: ''
            });
        }

        // Total RMS torque effort during STS, summed across joints (Table 6.2).
        const torqueChart = document.getElementById('torqueChart');
        if (torqueChart) {
            renderBars(torqueChart, [
                ['PID', 140.1], ['LQR', 163.1], ['SMC', 47.5],
                ['MFAC', 182.6], ['Proposed', 26.6]
            ], {
                max: 200, unit: ' Nm', fix: 1, tickFix: 0,
                highlight: 'Proposed', tooltip: true
            });
        }

    }

});
