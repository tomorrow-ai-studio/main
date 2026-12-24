// Video trong bản mock được vẽ bằng code (SVG theo thời gian t), vì trang mock chỉ chứa file văn bản.
import { useEffect, useRef, useState } from "react";

const SIZE = { "9:16": [360, 640], "16:9": [640, 360], "1:1": [480, 480] };
export const fmtTime = (s) => `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
const ease = (x) => 0.5 - Math.cos(Math.PI * clamp(x)) / 2;

// Tìm phần tử đang phát trong một chuỗi có thời lượng `d`
export function seqAt(items, t, dur = (x) => x.d) {
  let acc = 0;
  for (let i = 0; i < items.length; i++) {
    const d = dur(items[i]);
    if (t < acc + d || i === items.length - 1) return { item: items[i], index: i, start: acc, local: t - acc, p: clamp((t - acc) / d) };
    acc += d;
  }
  return null;
}

/**
 * Trình phát: render(t, w, h) trả về nội dung SVG cho thời điểm t.
 * chapters: [{ label, at }] hiện thành danh sách bấm để tua.
 */
export function VideoPlayer({ duration, render, ratio = "16:9", label, chapters, compact = false }) {
  const [t, setT] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [w, h] = SIZE[ratio] ?? SIZE["16:9"];
  const durRef = useRef(duration);
  durRef.current = duration;

  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    let last = performance.now();
    const step = (now) => {
      const dt = (now - last) / 1000;
      last = now;
      setT((x) => {
        const n = x + dt;
        if (n >= durRef.current) {
          setPlaying(false);
          return durRef.current;
        }
        return n;
      });
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [playing]);

  const toggle = () => {
    if (!playing && t >= duration - 0.05) setT(0);
    setPlaying(!playing);
  };
  const current = chapters ? [...chapters].reverse().find((c) => t >= c.at) : null;

  return (
    <figure className="vp" data-compact={compact || undefined}>
      <div className="vp__screen" data-ratio={ratio}>
        <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={label} preserveAspectRatio="xMidYMid slice">
          {render(Math.min(t, duration), w, h)}
        </svg>
        {!playing && (
          <button type="button" className="vp__big" onClick={toggle} aria-label={`Phát ${label}`}>
            <svg width="28" height="28" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
          </button>
        )}
      </div>
      <div className="vp__bar">
        <button type="button" className="vp__btn" onClick={toggle} aria-label={playing ? "Tạm dừng" : "Phát"}>
          {playing ? (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 4h4v16H6zM14 4h4v16h-4z" fill="currentColor" /></svg>
          ) : (
            <svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor" /></svg>
          )}
        </button>
        <input
          type="range" className="vp__seek" min={0} max={duration} step={0.05} value={t}
          onChange={(e) => setT(Number(e.target.value))} aria-label={`Tua ${label}`}
        />
        <span className="vp__tc ds-mono">{fmtTime(t)} / {fmtTime(duration)}</span>
      </div>
      {chapters && !compact && (
        <ol className="vp__chapters">
          {chapters.map((c) => (
            <li key={c.at}>
              <button type="button" aria-current={current === c || undefined} onClick={() => { setT(c.at + 0.01); }}>
                <span className="ds-mono">{fmtTime(c.at)}</span> {c.label}
              </button>
            </li>
          ))}
        </ol>
      )}
    </figure>
  );
}

// ---------------- Cảnh trong video sản phẩm ----------------

function Cat({ x, y, s = 1, stroke, fill, step }) {
  const bob = Math.sin(step * 2) * 4;
  return (
    <g transform={`translate(${x} ${y + bob}) scale(${s})`} fill={fill} stroke={stroke} strokeWidth={stroke ? 3 : 0}>
      <path d={`M40 -10 Q ${70 + Math.sin(step * 3) * 10} -40 60 -70`} fill="none" stroke={stroke ?? fill} strokeWidth="9" strokeLinecap="round" />
      <ellipse cx="0" cy="0" rx="48" ry="30" />
      <circle cx="-44" cy="-30" r="26" />
      <path d="M-66 -44 L-62 -72 L-46 -52 Z M-38 -54 L-26 -76 L-22 -48 Z" />
      <rect x="-34" y="20" width="10" height={22 + Math.sin(step * 6) * 4} rx="4" />
      <rect x="20" y="20" width="10" height={22 - Math.sin(step * 6) * 4} rx="4" />
      <circle cx="-52" cy="-34" r="3.5" fill={stroke ? stroke : "#161618"} stroke="none" />
    </g>
  );
}

/** Một khung hình của shot. sketch = nét chì cho animatic, ngược lại là bản màu. */
export function ShotFrame({ shot, t, w, h, p = 0, sketch = false, take = 0, subtitle }) {
  const hue = (shot.hue ?? 20) + take * 14;
  const id = `g${shot.no}${take}${sketch ? "s" : ""}`;
  const stroke = sketch ? "#42423f" : undefined;
  const ground = h * 0.74;
  const dir = Number(shot.no) % 2 ? 1 : -1;
  const catX = dir > 0 ? -w * 0.15 + p * w * 1.2 : w * 1.1 - p * w * 1.2;
  const zoom = 1 + ease(p) * 0.08;
  return (
    <g>
      {!sketch && (
        <defs>
          <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0" stopColor={`hsl(${hue} 40% 16%)`} />
            <stop offset="1" stopColor={`hsl(${(hue + 30) % 360} 70% 52%)`} />
          </linearGradient>
        </defs>
      )}
      <g transform={`translate(${w / 2} ${h / 2}) scale(${zoom}) translate(${-w / 2} ${-h / 2})`}>
        <rect width={w} height={h} fill={sketch ? "#f7f7f5" : `url(#${id})`} />
        {[0.15, 0.38, 0.62, 0.85].map((fx, i) => {
          const a = Math.sin(t * 2 + i) * 10;
          return (
            <g key={i} transform={`translate(${fx * w} 0) rotate(${a} 0 0)`}>
              <line x1="0" y1="0" x2="0" y2={h * 0.16} stroke={sketch ? stroke : "#2e2e2c"} strokeWidth="2" />
              <ellipse cx="0" cy={h * 0.16 + 14} rx="14" ry="18" fill={sketch ? "none" : "#ff4d3d"} stroke={stroke} strokeWidth="2" />
              {!sketch && <ellipse cx="0" cy={h * 0.16 + 14} rx="24" ry="28" fill="#f5b731" opacity={0.18 + 0.1 * Math.sin(t * 4 + i)} />}
            </g>
          );
        })}
        <rect x="0" y={ground} width={w} height={h - ground} fill={sketch ? "none" : `hsl(${hue} 30% 14%)`} stroke={stroke} strokeWidth="2" />
        <rect x={w * 0.58} y={ground - h * 0.12} width={w * 0.3} height={h * 0.12} fill={sketch ? "none" : "#167a40"} stroke={stroke ?? "#0b3520"} strokeWidth="2" />
        <Cat x={catX} y={ground - 30} s={Math.min(w, h) / 420} stroke={stroke} fill={sketch ? "none" : "#f08a24"} step={t} />
      </g>
      <text x="14" y="26" fontFamily="JetBrains Mono, monospace" fontSize="14" fill={sketch ? "#42423f" : "#ffffff"} opacity="0.9">SHOT {shot.no}{sketch ? " · ANIMATIC" : ""}</text>
      {subtitle && (
        <g>
          <rect x={w * 0.08} y={h - 70} width={w * 0.84} height="40" rx="8" fill="#000" opacity="0.55" />
          <text x={w / 2} y={h - 44} textAnchor="middle" fontFamily="Be Vietnam Pro, sans-serif" fontSize="16" fontWeight="600" fill="#fff">{subtitle}</text>
        </g>
      )}
    </g>
  );
}

const LINES = ["Chiều cuối năm, chợ hoa rộn ràng", "Có một vị khách nhỏ ghé qua…", "Đôi mắt sáng rực ánh đèn lồng", "Bánh chưng thơm quá!", "Cổng chợ cao vời vợi", "Một cành đào để mang về nhà", "Nghỉ chân dưới gốc mai", "Tết là về nhà. Follow để xem tập sau!"];

/** Render cả chuỗi shot: dùng cho animatic (sketch) và bản dựng cuối (màu + phụ đề) */
export const sequenceRender = (shots, { sketch = false, subtitles = false } = {}) => (t, w, h) => {
  const s = seqAt(shots, t, (x) => x.durationS);
  if (!s) return null;
  const take = s.item.selected ?? 0;
  return <ShotFrame shot={s.item} t={t} w={w} h={h} p={s.p} sketch={sketch} take={take} subtitle={subtitles ? LINES[s.index % LINES.length] : null} />;
};

export const shotsDuration = (shots) => shots.reduce((a, s) => a + s.durationS, 0);

// ---------------- Video hướng dẫn (slide động) ----------------

function wrap(text, max) {
  const out = [];
  let line = "";
  for (const word of text.split(" ")) {
    if ((line + " " + word).trim().length > max) {
      out.push(line.trim());
      line = word;
    } else line += " " + word;
  }
  if (line.trim()) out.push(line.trim());
  return out;
}

/** slides: [{ d, title, lines: [], nodes: [], active }] */
export const guideRender = (slides) => (t, w, h) => {
  const s = seqAt(slides, t);
  if (!s) return null;
  const { item, local, p } = s;
  const fadeIn = clamp(local / 0.5);
  const fadeOut = clamp((item.d - local) / 0.4);
  const o = Math.min(fadeIn, fadeOut);
  const nodes = item.nodes ?? [];
  const nw = Math.min(118, (w - 60) / Math.max(1, nodes.length) - 12);
  const gap = nodes.length > 1 ? (w - 60 - nw * nodes.length) / (nodes.length - 1) : 0;
  const ny = h - 92;
  const act = item.active ?? -1;
  return (
    <g>
      <rect width={w} height={h} fill="#161618" />
      <rect x="0" y={h - 4} width={w * clamp(t / slides.reduce((a, x) => a + x.d, 0))} height="4" fill="#ff4d3d" />
      <g opacity={o} transform={`translate(0 ${(1 - fadeIn) * 12})`}>
        <text x="30" y="40" fontFamily="JetBrains Mono, monospace" fontSize="12" fill="#ff9d8e">{item.kicker ?? ""}</text>
        {wrap(item.title, 34).map((ln, i) => (
          <text key={i} x="30" y={72 + i * 30} fontFamily="Be Vietnam Pro, sans-serif" fontSize="26" fontWeight="700" fill="#fff">{ln}</text>
        ))}
        {(item.lines ?? []).flatMap((ln, i) => {
          const show = clamp((local - 0.6 - i * 0.9) / 0.4);
          const base = 72 + wrap(item.title, 34).length * 30 + 12;
          return wrap(ln, 58).map((part, j) => (
            <text key={`${i}-${j}`} x="30" y={base + i * 44 + j * 20} opacity={show} fontFamily="Be Vietnam Pro, sans-serif" fontSize="15" fill="#c9c9c4">{j === 0 ? "— " : "   "}{part}</text>
          ));
        })}
      </g>
      {nodes.map((n, i) => {
        const x = 30 + i * (nw + gap);
        const on = i === act;
        const done = act >= 0 && i < act;
        return (
          <g key={n} opacity={clamp(local / 0.3)}>
            {i < nodes.length - 1 && <line x1={x + nw} y1={ny + 22} x2={x + nw + gap} y2={ny + 22} stroke="#42423f" strokeWidth="2" />}
            {on && i < nodes.length - 1 && <circle cx={x + nw + gap * ((local * 0.6) % 1)} cy={ny + 22} r="4" fill="#ff4d3d" />}
            <rect x={x} y={ny} width={nw} height="44" rx="8" fill={on ? "#ff4d3d" : done ? "#2e2e2c" : "#202021"} stroke={on ? "#ff6b5b" : "#42423f"} />
            <text x={x + nw / 2} y={ny + 27} textAnchor="middle" fontFamily="Be Vietnam Pro, sans-serif" fontSize={nw < 90 ? 11 : 13} fontWeight="600" fill={on ? "#0e0e10" : done ? "#a6a6a0" : "#efefec"}>{n}</text>
          </g>
        );
      })}
      {item.cat && <Cat x={w - 90} y={h * 0.42} s={0.7} fill="#f08a24" step={t} />}
      <text x={w - 30} y={h - 14} textAnchor="end" fontFamily="JetBrains Mono, monospace" fontSize="11" fill="#7d7d78" opacity={0.6 + 0.4 * p}>Studio</text>
    </g>
  );
};

export const chaptersOf = (slides) => {
  let at = 0;
  return slides.map((s) => {
    const c = { label: s.title, at };
    at += s.d;
    return c;
  });
};
export const slidesDuration = (slides) => slides.reduce((a, s) => a + s.d, 0);
