// Script do app Scriptable (iPhone) para o widget de quanto falta no mês.
export function widgetScript(api: string, home: string) {
  return `// Finanças da Casa: widget de quanto ainda dá para gastar no mês.
const API = "${api}";
const fmt = (n) => "R$ " + Math.round(n).toString().replace(/\\B(?=(\\d{3})+(?!\\d))/g, ".");
let d;
try { d = await new Request(API).loadJSON(); } catch (e) { d = { ok: false, mensagem: "Sem conexão" }; }
const w = new ListWidget();
w.url = "${home}";
w.refreshAfterDate = new Date(Date.now() + 30 * 60 * 1000);
const fam = config.widgetFamily || "small";
const neg = d.ok && d.remaining < 0;
if (fam.startsWith("accessory")) {
  const t = w.addText(d.ok ? (d.budget > 0 ? (neg ? "-" : "") + fmt(Math.abs(d.remaining)) : fmt(d.spent)) : "!");
  t.font = Font.boldSystemFont(16);
  if (fam !== "accessoryInline") w.addText(d.ok && d.budget > 0 ? "para gastar" : "gasto no mês").font = Font.systemFont(11);
} else {
  w.backgroundColor = Color.dynamic(new Color("#ffffff"), new Color("#1c1c1e"));
  const gray = Color.dynamic(new Color("#666666"), new Color("#9c9c9c"));
  const title = w.addText(d.ok && d.budget > 0 ? (neg ? "Passou do orçamento" : "Ainda pode gastar") : "Gasto no mês");
  title.font = Font.mediumSystemFont(12); title.textColor = gray;
  w.addSpacer(4);
  const big = w.addText(d.ok ? (d.budget > 0 ? fmt(Math.abs(d.remaining)) : fmt(d.spent)) : (d.mensagem || "Erro"));
  big.font = Font.boldSystemFont(26); big.minimumScaleFactor = 0.5;
  big.textColor = neg ? new Color("#dc3c3d") : Color.dynamic(new Color("#191919"), new Color("#ffffff"));
  w.addSpacer(6);
  if (d.ok && d.budget > 0) {
    const s = w.addText(d.perDay ? fmt(d.perDay) + " por dia · " + d.daysLeft + " dias" : "de " + fmt(d.budget));
    s.font = Font.systemFont(11); s.textColor = gray;
    if (d.forecastLeftover !== null && fam !== "small") {
      const f = w.addText("No ritmo atual " + (d.forecastLeftover >= 0 ? "sobram ~" : "faltam ~") + fmt(Math.abs(d.forecastLeftover)));
      f.font = Font.systemFont(11); f.textColor = gray;
    }
  }
}
Script.setWidget(w);
if (!config.runsInWidget) await w.presentSmall();
Script.complete();
`;
}
