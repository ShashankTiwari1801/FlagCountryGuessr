class WorldMapSDK {
    constructor(containerElement, options = {}) {
        this.container = typeof containerElement === 'string'
            ? document.querySelector(containerElement)
            : containerElement;

        if (!this.container) {
            throw new Error("WorldMapSDK: Container element not found.");
        }

        this.options = {
            topoJsonUrl: options.topoJsonUrl || "https://cdn.jsdelivr.net/npm/world-atlas@2.0.2/countries-50m.json",
            onCountryClick: options.onCountryClick || (() => {}),
            onCountryHover: options.onCountryHover || (() => {}),
            onCountryLeave: options.onCountryLeave || (() => {}),
            defaultColor: options.defaultColor || "#1e293b",
            hoverColor: options.hoverColor || "#38bdf8",
            selectedColor: options.selectedColor || "#f43f5e",
            waterColor: options.waterColor || "#0b132b",
            enableZoom: options.enableZoom !== undefined ? options.enableZoom : true,
            showTooltip: options.showTooltip !== undefined ? options.showTooltip : true,
            showCountryNameInTooltip: options.showCountryNameInTooltip !== undefined ? options.showCountryNameInTooltip : true,
            ...options
        };

        this.selectedCountryId = null;
        this.countryDataMap = new Map();
        this.init();
    }

    async init() {
        this.container.style.position = 'relative';
        this.container.style.overflow = 'hidden';
        this.container.style.backgroundColor = this.options.waterColor;

        const width = this.container.offsetWidth || 800;
        const height = this.container.offsetHeight || 600;

        this.svg = d3.select(this.container)
            .append("svg")
            .attr("viewBox", [0, 0, width, height])
            .style("width", "100%")
            .style("height", "100%");

        this.g = this.svg.append("g");

        this.projection = d3.geoNaturalEarth1()
            .scale(width / 5.5)
            .translate([width / 2, height / 2]);

        this.path = d3.geoPath().projection(this.projection);

        if (this.options.enableZoom) {
            this.zoom = d3.zoom()
                .scaleExtent([1, 25])
                .on("zoom", (event) => {
                    this.g.attr("transform", event.transform);
                });
            this.svg.call(this.zoom);
        }

        if (this.options.showTooltip) {
            this.tooltip = document.createElement('div');
            this.tooltip.className = 'world-map-sdk-tooltip';
            this.tooltip.style.cssText = `
                position: absolute; display: none; pointer-events: none;
                background: rgba(15, 23, 42, 0.92); backdrop-filter: blur(12px);
                color: #f8fafc; padding: 10px 14px; border-radius: 8px;
                font-family: 'Inter', sans-serif; font-size: 0.85rem;
                border: 1px solid rgba(255,255,255,0.15); z-index: 100;
                box-shadow: 0 10px 25px rgba(0,0,0,0.4);
            `;
            this.container.appendChild(this.tooltip);
        }

        try {
            const res = await fetch(this.options.topoJsonUrl);
            const data = await res.json();
            this.countries = topojson.feature(data, data.objects.countries).features;
            this.renderMap();
        } catch (err) {
            console.error("WorldMapSDK: Failed to load high-precision map topology", err);
        }
    }

    renderMap() {
        const self = this;

        this.g.selectAll("path")
            .data(this.countries)
            .join("path")
            .attr("class", "sdk-country")
            .attr("d", this.path)
            .attr("fill", d => {
                const custom = this.countryDataMap.get(d.id);
                return custom && custom.color ? custom.color : this.options.defaultColor;
            })
            .attr("transform", d => {
                const custom = self.countryDataMap.get(d.id);
                const scale = custom && custom.scale !== undefined ? custom.scale : 1;
                if (scale === 1) return null;
                let [cx, cy] = self.path.centroid(d);
                if (isNaN(cx) || isNaN(cy)) {
                    const bounds = self.path.bounds(d);
                    cx = (bounds[0][0] + bounds[1][0]) / 2;
                    cy = (bounds[0][1] + bounds[1][1]) / 2;
                }
                return `translate(${cx}, ${cy}) scale(${scale}) translate(${-cx}, ${-cy})`;
            })
            .attr("stroke", "rgba(255, 255, 255, 0.12)")
            .attr("stroke-width", "0.4px")
            .style("cursor", "pointer")
            .style("transition", "fill 0.15s ease, stroke 0.15s ease")
            .on("mouseenter", function(event, d) {
                d3.select(this)
                    .attr("fill", self.options.hoverColor)
                    .attr("stroke", "#ffffff")
                    .attr("stroke-width", "0.8px");

                const showName = self.options.showCountryNameInTooltip !== undefined ? self.options.showCountryNameInTooltip : true;
                const name = showName ? (d.properties.name || "Unknown") : "";
                const customData = self.countryDataMap.get(d.id) || {};

                if (self.options.showTooltip) {
                    const parts = [name, customData.tooltipHtml].filter(Boolean);
                    if (parts.length > 0) {
                        self.tooltip.innerHTML = parts.join('<br/>');
                        self.tooltip.style.display = 'block';
                    } else {
                        self.tooltip.style.display = 'none';
                    }
                }
                self.options.onCountryHover(d, customData);
            })
            .on("mousemove", (event) => {
                if (!self.options.showTooltip) return;
                const box = self.container.getBoundingClientRect();
                self.tooltip.style.left = (event.clientX - box.left + 15) + 'px';
                self.tooltip.style.top = (event.clientY - box.top + 15) + 'px';
            })
            .on("mouseleave", function(event, d) {
                const isSelected = self.selectedCountryId === d.id;
                const custom = self.countryDataMap.get(d.id);
                const fillColor = isSelected ? self.options.selectedColor : (custom && custom.color ? custom.color : self.options.defaultColor);

                d3.select(this)
                    .attr("fill", fillColor)
                    .attr("stroke", "rgba(255, 255, 255, 0.12)")
                    .attr("stroke-width", "0.4px");

                if (self.options.showTooltip) {
                    self.tooltip.style.display = 'none';
                }
                self.options.onCountryLeave(d);
            })
            .on("click", (event, d) => {
                self.selectedCountryId = d.id;
                this.options.onCountryClick(d, this.countryDataMap.get(d.id));
                this.zoomToCountry(d);
            });
    }

    zoomToCountry(feature) {
        const [[x0, y0], [x1, y1]] = this.path.bounds(feature);
        const width = this.container.offsetWidth;
        const height = this.container.offsetHeight;

        this.svg.transition().duration(750).call(
            this.zoom.transform,
            d3.zoomIdentity
                .translate(width / 2, height / 2)
                .scale(Math.min(10, 0.85 / Math.max((x1 - x0) / width, (y1 - y0) / height)))
                .translate(-(x0 + x1) / 2, -(y0 + y1) / 2)
        );
    }

    resetZoom() {
        this.svg.transition().duration(500).call(this.zoom.transform, d3.zoomIdentity);
    }

    setCountryData(countryId, data) {
        const existing = this.countryDataMap.get(countryId) || {};
        this.countryDataMap.set(countryId, { ...existing, ...data });
        this.updateCountryElement(countryId);
    }

    setCountryColor(countryId, color) {
        this.setCountryData(countryId, { color });
    }

    setCountryScale(countryId, scale) {
        this.setCountryData(countryId, { scale: Number(scale) });
    }

    clickCountry(countryId) {
        if (!this.countries) return;
        const feature = this.countries.find(c => c.id === countryId || String(c.id) === String(countryId));
        if (!feature) return;
        this.selectedCountryId = feature.id;
        this.options.onCountryClick(feature, this.countryDataMap.get(feature.id));
        this.zoomToCountry(feature);
    }

    getCountries() {
        if (!this.countries) return [];
        return this.countries.map(c => ({
            id: c.id,
            name: c.properties.name || "Unknown",
            data: this.countryDataMap.get(c.id) || {}
        })).sort((a, b) => a.name.localeCompare(b.name));
    }

    resetCountry(countryId) {
        this.countryDataMap.delete(countryId);
        this.updateCountryElement(countryId);
    }

    resetAll() {
        this.countryDataMap.clear();
        this.updateMapVisuals();
        this.resetZoom();
    }

    updateCountryElement(countryId) {
        const self = this;
        this.g.selectAll("path")
            .filter(d => d.id === countryId || String(d.id) === String(countryId))
            .attr("fill", d => {
                const custom = self.countryDataMap.get(d.id);
                return custom && custom.color ? custom.color : self.options.defaultColor;
            })
            .attr("transform", d => {
                const custom = self.countryDataMap.get(d.id);
                const scale = custom && custom.scale !== undefined ? custom.scale : 1;
                if (scale === 1) return null;
                let [cx, cy] = self.path.centroid(d);
                if (isNaN(cx) || isNaN(cy)) {
                    const bounds = self.path.bounds(d);
                    cx = (bounds[0][0] + bounds[1][0]) / 2;
                    cy = (bounds[0][1] + bounds[1][1]) / 2;
                }
                return `translate(${cx}, ${cy}) scale(${scale}) translate(${-cx}, ${-cy})`;
            });
    }

    updateColors() {
        this.updateMapVisuals();
    }

    updateMapVisuals() {
        const self = this;
        this.g.selectAll("path")
            .attr("fill", d => {
                const custom = self.countryDataMap.get(d.id);
                return custom && custom.color ? custom.color : self.options.defaultColor;
            })
            .attr("transform", d => {
                const custom = self.countryDataMap.get(d.id);
                const scale = custom && custom.scale !== undefined ? custom.scale : 1;
                if (scale === 1) return null;
                let [cx, cy] = self.path.centroid(d);
                if (isNaN(cx) || isNaN(cy)) {
                    const bounds = self.path.bounds(d);
                    cx = (bounds[0][0] + bounds[1][0]) / 2;
                    cy = (bounds[0][1] + bounds[1][1]) / 2;
                }
                return `translate(${cx}, ${cy}) scale(${scale}) translate(${-cx}, ${-cy})`;
            });
    }

    destroy() {
        this.container.innerHTML = '';
    }
}
