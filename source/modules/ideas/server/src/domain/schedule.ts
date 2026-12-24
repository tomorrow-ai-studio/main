// Lịch quét: tính lần quét tới và cron cho Temporal Schedule (giống mock studio-ui/src/pages/Scout.jsx).
export type Frequency = "daily" | "twice" | "weekly" | "manual";
export interface ScheduleCfg { enabled: boolean; frequency: Frequency; time: string; weekday: number }

const hm = (t: string) => { const [h, m] = t.split(":").map(Number); return { h: h ?? 0, m: m ?? 0 }; };

/** Biểu thức cron (giờ địa phương của Schedule). null = không lập lịch. */
export function toCron(c: ScheduleCfg): string[] | null {
  if (!c.enabled || c.frequency === "manual") return null;
  const { h, m } = hm(c.time);
  if (c.frequency === "daily") return [`${m} ${h} * * *`];
  if (c.frequency === "twice") return [`${m} ${h} * * *`, `${m} ${(h + 12) % 24} * * *`];
  return [`${m} ${h} * * ${c.weekday}`];
}

export function nextScan(c: ScheduleCfg, now = new Date()): Date | null {
  if (!c.enabled || c.frequency === "manual") return null;
  const { h, m } = hm(c.time);
  const hours = c.frequency === "twice" ? [h, (h + 12) % 24] : [h];
  for (let d = 0; d <= 7; d++) {
    for (const hh of [...hours].sort((a, b) => a - b)) {
      const t = new Date(now);
      t.setDate(now.getDate() + d);
      t.setHours(hh, m, 0, 0);
      if (t <= now) continue;
      if (c.frequency === "weekly" && t.getDay() !== c.weekday) continue;
      return t;
    }
  }
  return null;
}
