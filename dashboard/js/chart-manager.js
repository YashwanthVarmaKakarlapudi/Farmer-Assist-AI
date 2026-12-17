// Chart.js stacked bar chart comparing Verified Acres + Voice Intent vs. Safe Regional Limit

export class CropSaturationChart {
  constructor(canvasEl) {
    this.canvasEl = canvasEl;
    this.chart = null;
  }

  update(cropsObj) {
    if (!this.canvasEl || typeof window.Chart === "undefined") return;

    const entries = Object.entries(cropsObj || {})
      .filter(([, c]) => c && typeof c === "object" && c.name);
    if (!entries.length) return;

    const labels = entries.map(([, c]) => c.name);
    const verifiedData = entries.map(([, c]) => Number(c.apiAcres || 0));
    const voiceIntentData = entries.map(([, c]) => Number(c.voiceAcres || 0));
    const safeLimitData = entries.map(([, c]) => Number(c.safeLimit || 0));

    if (!this.chart) {
      const ctx = this.canvasEl.getContext("2d");
      this.chart = new window.Chart(ctx, {
        type: "bar",
        data: {
          labels,
          datasets: [
            {
              label: "MoA APY Baseline + Verified",
              data: verifiedData,
              backgroundColor: "#0f766e",
              borderRadius: { topLeft: 0, topRight: 0, bottomLeft: 4, bottomRight: 4 },
              stack: "committed",
              barPercentage: 0.7,
              categoryPercentage: 0.72
            },
            {
              label: "Pre-Sowing Voice Intent",
              data: voiceIntentData,
              backgroundColor: "#f59e0b",
              borderRadius: { topLeft: 4, topRight: 4, bottomLeft: 0, bottomRight: 0 },
              stack: "committed",
              barPercentage: 0.7,
              categoryPercentage: 0.72
            },
            {
              label: "Safe District Limit",
              data: safeLimitData,
              backgroundColor: "rgba(100, 116, 139, 0.25)",
              borderColor: "#475569",
              borderWidth: 1.5,
              borderDash: [4, 4],
              borderRadius: 4,
              stack: "limit",
              barPercentage: 0.7,
              categoryPercentage: 0.72
            }
          ]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          animation: { duration: 350 },
          interaction: { mode: "index", intersect: false },
          plugins: {
            legend: {
              position: "top",
              align: "end",
              labels: {
                boxWidth: 12,
                boxHeight: 12,
                usePointStyle: true,
                pointStyle: "rectRounded",
                font: { size: 11, weight: "600" },
                color: "#334155"
              }
            },
            tooltip: {
              backgroundColor: "#0f172a",
              padding: 10,
              callbacks: {
                afterBody(items) {
                  if (!items || !items.length) return "";
                  const idx = items[0].dataIndex;
                  const total =
                    Number(verifiedData[idx] || 0) + Number(voiceIntentData[idx] || 0);
                  const limit = Number(safeLimitData[idx] || 1);
                  const pct = Math.round((total / limit) * 100);
                  return `Total Committed: ${total} ac (${pct}% of limit)`;
                }
              }
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                color: "#1e293b",
                font: { size: 12, weight: "600" }
              }
            },
            y: {
              beginAtZero: true,
              title: {
                display: true,
                text: "Acres",
                color: "#64748b",
                font: { size: 11, weight: "600" }
              },
              grid: { color: "#f1f5f9" },
              ticks: {
                color: "#475569",
                font: { size: 11 }
              }
            }
          }
        }
      });
      return;
    }

    this.chart.data.labels = labels;
    this.chart.data.datasets[0].data = verifiedData;
    this.chart.data.datasets[1].data = voiceIntentData;
    this.chart.data.datasets[2].data = safeLimitData;
    this.chart.update();
  }
}
