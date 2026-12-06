"""Gera o burndown chart do Sprint 1 a partir de dados_sprint1.csv.

Uso: python burndown.py
Saída: burndown_sprint1.png
"""
import pandas as pd
import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import matplotlib.dates as mdates

CSV = "dados_sprint1.csv"
OUT = "burndown_sprint1.png"

df = pd.read_csv(CSV, parse_dates=["data"])
total = int(df["pontos_concluidos_no_dia"].sum())  # âmbito total (pts)

# Ponto inicial (dia antes do 1.º dia) para a linha começar no total
inicio = df["data"].iloc[0] - pd.Timedelta(days=1)
datas = [inicio] + df["data"].tolist()
real = [total] + df["pontos_restantes"].tolist()

# Linha ideal: descida linear em dias de calendário
n = len(datas) - 1
ideal = [total * (1 - i / n) for i in range(n + 1)]

fig, (ax, ax2) = plt.subplots(
    2, 1, figsize=(11, 7), sharex=True,
    gridspec_kw={"height_ratios": [3, 1], "hspace": 0.08},
)

ax.plot(datas, ideal, "--", color="gray", label="Ideal")
ax.plot(datas, real, "-o", color="#1f77b4", markersize=4, label="Real")
ax.fill_between(datas, ideal, real, where=[r > i for r, i in zip(real, ideal)],
                color="#d62728", alpha=0.12, label="Atraso face ao ideal")
ax.fill_between(datas, ideal, real, where=[r <= i for r, i in zip(real, ideal)],
                color="#2ca02c", alpha=0.12, label="Adiantado face ao ideal")
ax.set_ylabel("Pontos restantes")
ax.set_ylim(0, total + 5)
ax.set_title(f"Burndown – Sprint 1 ({datas[1]:%d/%m} – {datas[-1]:%d/%m/%Y}, {total} pontos)")
ax.grid(alpha=0.3)
ax.legend()

ax2.bar(df["data"], df["pontos_concluidos_no_dia"], color="#1f77b4")
ax2.set_ylabel("Pontos/dia")
ax2.grid(alpha=0.3, axis="y")
ax2.xaxis.set_major_formatter(mdates.DateFormatter("%d/%m"))
ax2.xaxis.set_major_locator(mdates.DayLocator(interval=2))
plt.setp(ax2.get_xticklabels(), rotation=45, ha="right")

fig.savefig(OUT, dpi=200, bbox_inches="tight")
print(f"Guardado: {OUT}")
