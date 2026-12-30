import type { DealWeather } from "@/lib/deal-weather";

const ICON: Record<DealWeather["sky"], { icon: string; label: string }> = {
  sun: { icon: "☀️", label: "Soleil" },
  partly: { icon: "⛅", label: "Éclaircies" },
  cloud: { icon: "☁️", label: "Nuageux" },
  rain: { icon: "🌧️", label: "Pluie" },
  snow: { icon: "❄️", label: "Neige" },
};

// Une ligne de météo pour la carte d'un bon plan (espace membre).
export default function WeatherLine({ w, className = "text-sm" }: { w?: DealWeather; className?: string }) {
  if (!w) return null;
  const s = ICON[w.sky];
  return (
    <p className={`${className} text-slate-600`}>
      <span aria-label={s.label} title={s.label} className="mr-1">
        {s.icon}
      </span>
      <span className="font-medium text-slate-700">{w.note}</span> : {w.tmin}° / {w.tmax}° · {w.rain}
    </p>
  );
}
