import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Activity, AlertTriangle, Bookmark, CalendarDays, Check, CheckCircle2,
  ChevronLeft, ChevronRight, Copy, Heart, Menu, MessageSquareText, Monitor, Moon, Radio,
  Repeat2,
  Search, Sparkles, Sun, TrendingUp,
  Users, X
, Mail } from "lucide-react";
import postsData from "./data/posts.json";
import peopleData from "./data/people.json";
import historyData from "./data/history.json";
import statusData from "./data/status.json";

/**
 * ResetRadar
 * Dependencies: react, lucide-react, Tailwind CSS
 * Data comes from src/data/*.json (posts / people / history / status),
 * refreshed hourly by Muse and deployed automatically.
 */

type Provider = "openai" | "google" | "anthropic";
type PostCategory = "reset" | "person";
type ThemeMode = "system" | "light" | "dark";
type NavKey = "feed" | "people" | "probability" | "history" | "bookmarks";

type Post = {
  id: string;
  provider: Provider;
  providerLabel: string;
  category: PostCategory;
  author: string;
  handle: string;
  avatarUrl?: string;
  role: string;
  publishedAt: string; // ISO timestamp or YYYY-MM-DD HH:mm:ss interpreted as Beijing time by the API contract
  timeVerified?: boolean; // true when publishedAt carries a real publish time (via Grok X search); otherwise date-only display
  summary: string;
  originalText: string;
  sourceNote: string;
  sourceUrl?: string;
  sourceVerified: boolean;
  pinned?: boolean;
  reset?: {
    announcedAt?: string;
    effectiveAt?: string;
    expiresAt?: string;
    probability24h?: number;
    probabilityReason?: string;
    resetNote?: string;
  };
  likes: number;
  reposts: number;
  liked: boolean;
  reposted: boolean;
  bookmarked: boolean;
};

type Person = {
  name: string;
  handle: string;
  provider: Provider;
  role: string;
  initials: string;
  avatarUrl?: string;
};

const PROVIDERS: Record<Provider, { name: string; product: string; color: string }> = {
  openai: { name: "OpenAI", product: "ChatGPT / Codex", color: "text-emerald-500" },
  google: { name: "Google", product: "Gemini / Antigravity", color: "text-blue-500" },
  anthropic: { name: "Anthropic", product: "Claude / Claude Code", color: "text-orange-500" },
};

// Brand icons from Lobe Icons (@lobehub/icons-static-svg, MIT): OpenAI / Gemini / Claude.
// Inline SVG paths with fill=currentColor so they follow the provider color in both themes.
const PROVIDER_BORDER: Record<Provider, string> = {
  openai: "border-l-emerald-500",
  google: "border-l-blue-500",
  anthropic: "border-l-orange-500",
};

// 信号脉冲点用的厂商色（十六进制，供行内样式使用）
const PROVIDER_DOT: Record<Provider, string> = {
  openai: "#10b981",
  google: "#3b82f6",
  anthropic: "#f97316",
};

const PROVIDER_ICON_PATHS: Record<Provider, string> = {
  openai: "M9.205 8.658v-2.26c0-.19.072-.333.238-.428l4.543-2.616c.619-.357 1.356-.523 2.117-.523 2.854 0 4.662 2.212 4.662 4.566 0 .167 0 .357-.024.547l-4.71-2.759a.797.797 0 00-.856 0l-5.97 3.473zm10.609 8.8V12.06c0-.333-.143-.57-.429-.737l-5.97-3.473 1.95-1.118a.433.433 0 01.476 0l4.543 2.617c1.309.76 2.189 2.378 2.189 3.948 0 1.808-1.07 3.473-2.76 4.163zM7.802 12.703l-1.95-1.142c-.167-.095-.239-.238-.239-.428V5.899c0-2.545 1.95-4.472 4.591-4.472 1 0 1.927.333 2.712.928L8.23 5.067c-.285.166-.428.404-.428.737v6.898zM12 15.128l-2.795-1.57v-3.33L12 8.658l2.795 1.57v3.33L12 15.128zm1.796 7.23c-1 0-1.927-.332-2.712-.927l4.686-2.712c.285-.166.428-.404.428-.737v-6.898l1.974 1.142c.167.095.238.238.238.428v5.233c0 2.545-1.974 4.472-4.614 4.472zm-5.637-5.303l-4.544-2.617c-1.308-.761-2.188-2.378-2.188-3.948A4.482 4.482 0 014.21 6.327v5.423c0 .333.143.571.428.738l5.947 3.449-1.95 1.118a.432.432 0 01-.476 0zm-.262 3.9c-2.688 0-4.662-2.021-4.662-4.519 0-.19.024-.38.047-.57l4.686 2.71c.286.167.571.167.856 0l5.97-3.448v2.26c0 .19-.07.333-.237.428l-4.543 2.616c-.619.357-1.356.523-2.117.523zm5.899 2.83a5.947 5.947 0 005.827-4.756C22.287 18.339 24 15.84 24 13.296c0-1.665-.713-3.282-1.998-4.448.119-.5.19-.999.19-1.498 0-3.401-2.759-5.947-5.946-5.947-.642 0-1.26.095-1.88.31A5.962 5.962 0 0010.205 0a5.947 5.947 0 00-5.827 4.757C1.713 5.447 0 7.945 0 10.49c0 1.666.713 3.283 1.998 4.448-.119.5-.19 1-.19 1.499 0 3.401 2.759 5.946 5.946 5.946.642 0 1.26-.095 1.88-.309a5.96 5.96 0 004.162 1.713z",
  google: "M20.616 10.835a14.147 14.147 0 01-4.45-3.001 14.111 14.111 0 01-3.678-6.452.503.503 0 00-.975 0 14.134 14.134 0 01-3.679 6.452 14.155 14.155 0 01-4.45 3.001c-.65.28-1.318.505-2.002.678a.502.502 0 000 .975c.684.172 1.35.397 2.002.677a14.147 14.147 0 014.45 3.001 14.112 14.112 0 013.679 6.453.502.502 0 00.975 0c.172-.685.397-1.351.677-2.003a14.145 14.145 0 013.001-4.45 14.113 14.113 0 016.453-3.678.503.503 0 000-.975 13.245 13.245 0 01-2.003-.678z",
  anthropic: "M4.709 15.955l4.72-2.647.08-.23-.08-.128H9.2l-.79-.048-2.698-.073-2.339-.097-2.266-.122-.571-.121L0 11.784l.055-.352.48-.321.686.06 1.52.103 2.278.158 1.652.097 2.449.255h.389l.055-.157-.134-.098-.103-.097-2.358-1.596-2.552-1.688-1.336-.972-.724-.491-.364-.462-.158-1.008.656-.722.881.06.225.061.893.686 1.908 1.476 2.491 1.833.365.304.145-.103.019-.073-.164-.274-1.355-2.446-1.446-2.49-.644-1.032-.17-.619a2.97 2.97 0 01-.104-.729L6.283.134 6.696 0l.996.134.42.364.62 1.414 1.002 2.229 1.555 3.03.456.898.243.832.091.255h.158V9.01l.128-1.706.237-2.095.23-2.695.08-.76.376-.91.747-.492.584.28.48.685-.067.444-.286 1.851-.559 2.903-.364 1.942h.212l.243-.242.985-1.306 1.652-2.064.73-.82.85-.904.547-.431h1.033l.76 1.129-.34 1.166-1.064 1.347-.881 1.142-1.264 1.7-.79 1.36.073.11.188-.02 2.856-.606 1.543-.28 1.841-.315.833.388.091.395-.328.807-1.969.486-2.309.462-3.439.813-.042.03.049.061 1.549.146.662.036h1.622l3.02.225.79.522.474.638-.079.485-1.215.62-1.64-.389-3.829-.91-1.312-.329h-.182v.11l1.093 1.068 2.006 1.81 2.509 2.33.127.578-.322.455-.34-.049-2.205-1.657-.851-.747-1.926-1.62h-.128v.17l.444.649 2.345 3.521.122 1.08-.17.353-.608.213-.668-.122-1.374-1.925-1.415-2.167-1.143-1.943-.14.08-.674 7.254-.316.37-.729.28-.607-.461-.322-.747.322-1.476.389-1.924.315-1.53.286-1.9.17-.632-.012-.042-.14.018-1.434 1.967-2.18 2.945-1.726 1.845-.414.164-.717-.37.067-.662.401-.589 2.388-3.036 1.44-1.882.93-1.086-.006-.158h-.055L4.132 18.56l-1.13.146-.487-.456.061-.746.231-.243 1.908-1.312-.006.006z",
};

type ProviderStatus = { probability24h: number; probabilityReason: string; summary: string; lastResetAt: string; lastResetTitle: string };
const STATUS = statusData as { updatedAt: string; providers: Record<Provider, ProviderStatus> };

const PEOPLE = peopleData as Person[];

const INITIAL_POSTS = postsData as unknown as Post[];

const HISTORY = historyData as { at: string; provider: Provider; title: string; detail: string }[];

const TIME_ZONE = "Asia/Shanghai";
const dateFormatter = new Intl.DateTimeFormat("zh-CN", {
  timeZone: TIME_ZONE,
  year: "numeric", month: "2-digit", day: "2-digit",
  hour: "2-digit", minute: "2-digit", second: "2-digit",
  hourCycle: "h23",
});

function formatBeijingTime(value?: string) {
  if (!value) return "待确认";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "待确认";
  const parts = Object.fromEntries(dateFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day} ${parts.hour}:${parts.minute}:${parts.second}`;
}

function formatBeijingDate(value?: string) {
  if (!value) return "待确认";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "待确认";
  const parts = Object.fromEntries(dateFormatter.formatToParts(date).map((p) => [p.type, p.value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

/** 概率阈值配色：<50% 翠绿 / 50–75% 琥珀 / ≥75% 红，与 ResetDetails 的阈值逻辑一致 */
function probToneClass(p: number) {
  if (p >= 75) return { text: "text-red-500", bar: "bg-red-500" };
  if (p >= 50) return { text: "text-amber-500", bar: "bg-amber-500" };
  return { text: "text-emerald-500", bar: "bg-emerald-500" };
}

/** 数字滚动动画：600ms 内从 0 滚动到目标值；减弱动效偏好下直接显示目标值 */
function useCountUp(target: number, duration = 600) {
  const [value, setValue] = useState(0);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setValue(target);
      return;
    }
    let raf = 0;
    const start = performance.now();
    const tick = (nowMs: number) => {
      const p = Math.min(1, (nowMs - start) / duration);
      setValue(Math.round(target * (1 - Math.pow(1 - p, 3))));
      if (p < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return value;
}

/** 滚动显现：进入视口时淡入上浮一次；减弱动效偏好下直接显示 */
function Reveal({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.classList.add("is-visible");
      return;
    }
    const io = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) { entry.target.classList.add("is-visible"); io.disconnect(); }
      }
    }, { threshold: 0.1 });
    io.observe(el);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} className={`reveal ${className}`}>{children}</div>;
}

/** 章节编号眉题：Waft 式 12px 全大写拉丁字母 + 宽字母间距 + 细横线 */
function SectionEyebrow({ no, label }: { no: string; label: string }) {
  return (
    <div className="mb-1.5 flex items-center gap-2 text-[11px] font-bold tracking-[0.22em] text-[var(--muted)]">
      <span className="font-mono">{no}</span>
      <span aria-hidden className="h-px w-6 bg-[var(--muted)] opacity-50" />
      <span>{label}</span>
    </div>
  );
}

/** 「一次重置是怎么发生的」三步演示：真实事件 2026-12-02 / 12-03 Codex 第二次重置 */
const RESET_JOURNEY_STEPS = [
  {
    key: "announced",
    label: "宣布",
    time: "12月2日 12:44",
    title: "Tibo 承诺：明天 EOD 前再重置一次",
    body: "第一次 Codex 全局重置落地后，Tibo 发帖确认全部完成，并承诺 12月3日下班前再重置一次，不再给具体时间。",
    prob: "概率 → 85%",
  },
  {
    key: "effective",
    label: "生效",
    time: "12月3日 15:47",
    title: "Tibo：dot 已确认重置完成",
    body: "“My dot just confirmed that the reset is done.”第二次重置正式落地。",
    prob: "概率 85% · 待复核",
  },
  {
    key: "credited",
    label: "到账",
    time: "12月3日 16:21",
    title: "额度恢复，提醒邮件发出",
    body: "概率从 85% 回落到 15%，「已重置」提醒邮件发给 2 位订阅者。",
    prob: "概率 85% → 15%",
  },
];

function ResetJourney() {
  const [step, setStep] = useState(0);
  const [autoPlayed, setAutoPlayed] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);
  const userPicked = useRef(false);
  // 滚动进入视口时自动播放一次；用户点过步骤后不再自动切换；减弱动效偏好下不自动播放
  useEffect(() => {
    const el = rootRef.current;
    if (!el || autoPlayed) return;
    if (typeof IntersectionObserver === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const timers: number[] = [];
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      setAutoPlayed(true);
      if (userPicked.current) return;
      timers.push(window.setTimeout(() => { if (!userPicked.current) setStep(1); }, 900));
      timers.push(window.setTimeout(() => { if (!userPicked.current) setStep(2); }, 1800));
    }, { threshold: 0.3 });
    io.observe(el);
    return () => { io.disconnect(); timers.forEach((t) => window.clearTimeout(t)); };
  }, [autoPlayed]);
  const current = RESET_JOURNEY_STEPS[step];
  return (
    <div ref={rootRef} className="rounded-2xl border border-[var(--line)] p-4">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        <h3 className="font-display text-sm font-extrabold">一次重置是怎么发生的</h3>
        <span className="text-[10px] text-[var(--muted)]">真实记录 · 2026-12-02 / 12-03 Codex</span>
      </div>
      <div className="mt-4 flex items-center">
        {RESET_JOURNEY_STEPS.map((s, i) => (
          <React.Fragment key={s.key}>
            <button onClick={() => { userPicked.current = true; setStep(i); }} aria-current={i === step} className="flex shrink-0 flex-col items-center gap-1.5">
              <span className={`grid h-7 w-7 place-items-center rounded-full border text-[11px] font-black ${i < step ? "border-emerald-500 bg-emerald-500 text-white" : i === step ? "border-blue-500 bg-blue-500 text-white" : "border-[var(--line)] text-[var(--muted)]"}`}>{i < step ? "✓" : i + 1}</span>
              <span className={`text-[11px] font-bold ${i === step ? "text-[var(--text)]" : "text-[var(--muted)]"}`}>{s.label}</span>
            </button>
            {i < RESET_JOURNEY_STEPS.length - 1 && <span aria-hidden className={`mx-2 mb-5 h-px flex-1 ${i < step ? "bg-emerald-500" : "bg-[var(--line)]"}`} />}
          </React.Fragment>
        ))}
      </div>
      <div className="mt-3 rounded-xl bg-[var(--surface-2)] p-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-mono text-[11px] text-[var(--muted)]">{current.time}</span>
          <span className="rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-500">{current.prob}</span>
        </div>
        <p className="mt-2 text-xs font-bold leading-5">{current.title}</p>
        <p className="mt-1 text-xs leading-6 text-[var(--muted)]">{current.body}</p>
      </div>
    </div>
  );
}

function useTheme() {
  const [mode, setMode] = useState<ThemeMode>(() => {
    try {
      const saved = localStorage.getItem("resetradar-theme");
      return saved === "light" || saved === "dark" ? saved : "system";
    } catch {
      return "system";
    }
  });
  const [systemDark, setSystemDark] = useState(false);

  useEffect(() => {
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    setSystemDark(media.matches);
    const onChange = (event: MediaQueryListEvent) => setSystemDark(event.matches);
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, []);

  useEffect(() => {
    try { localStorage.setItem("resetradar-theme", mode); } catch { /* storage may be unavailable */ }
  }, [mode]);

  return { mode, setMode, isDark: mode === "system" ? systemDark : mode === "dark" };
}

function useToast() {
  const [message, setMessage] = useState("");
  const show = useCallback((next: string) => {
    setMessage(next);
    window.setTimeout(() => setMessage((current) => current === next ? "" : current), 2600);
  }, []);
  return { message, show };
}

function Avatar({ name, provider, avatarUrl, small = false }: { name: string; provider: Provider; avatarUrl?: string; small?: boolean }) {
  const [failed, setFailed] = useState(false);
  const initials = name.trim().split(/\s+/).slice(0, 2).map((part) => part[0]).join("").toUpperCase();
  const colors: Record<Provider, string> = {
    openai: "from-emerald-500 to-teal-700",
    google: "from-blue-500 to-indigo-600",
    anthropic: "from-amber-500 to-orange-700",
  };
  const size = small ? "h-8 w-8 text-[10px]" : "h-10 w-10 text-xs";
  if (avatarUrl && !failed) {
    return <img src={avatarUrl} alt={`${name} 的头像`} loading="lazy" onError={() => setFailed(true)} className={`shrink-0 rounded-full object-cover ${size}`} />;
  }
  return (
    <div className={`grid shrink-0 place-items-center rounded-full bg-gradient-to-br ${colors[provider] ?? "from-gray-500 to-gray-700"} font-bold text-white ${size}`}>
      {initials}
    </div>
  );
}

function ProviderMark({ provider, small = false, medium = false }: { provider: Provider; small?: boolean; medium?: boolean }) {
  const item = PROVIDERS[provider];
  const path = PROVIDER_ICON_PATHS[provider];
  if (!item || !path) return null;
  return (
    <svg viewBox="0 0 24 24" role="img" aria-label={item.name} className={`${small ? "h-3.5 w-3.5" : medium ? "h-[18px] w-[18px]" : "h-5 w-5"} shrink-0 ${item.color}`} fill="currentColor" fillRule="evenodd">
      <path d={PROVIDER_ICON_PATHS[provider]} />
    </svg>
  );
}

function ThemeControl({ mode, onChange, compact = false }: { mode: ThemeMode; onChange: (mode: ThemeMode) => void; compact?: boolean }) {
  const options = [
    { id: "system" as const, label: "系统", Icon: Monitor },
    { id: "light" as const, label: "浅色", Icon: Sun },
    { id: "dark" as const, label: "深色", Icon: Moon },
  ];
  return (
    <div className={`grid grid-cols-3 gap-1 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] p-1 ${compact ? "w-full" : ""}`}>
      {options.map(({ id, label, Icon }) => (
        <button key={id} onClick={() => onChange(id)} aria-pressed={mode === id}
          className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-xs font-semibold transition ${mode === id ? "bg-[var(--surface)] text-[var(--text)] shadow-sm" : "text-[var(--muted)] hover:text-[var(--text)]"}`}>
          <Icon size={14} /><span>{label}</span>
        </button>
      ))}
    </div>
  );
}

function ResetDetails({ post }: { post: Post }) {
  const reset = post.reset;
  if (!reset) return null;
  const probability = Math.max(0, Math.min(100, reset.probability24h ?? 0));
  return (
    <div className="mt-3 overflow-hidden rounded-2xl border border-[var(--line)]">
      <div className="flex items-center justify-between border-b border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3">
        <div className="flex items-center gap-2 text-sm font-bold"><Activity size={16} className="text-emerald-500" />额度重置详情<span className="text-[10px] font-normal text-[var(--muted)]">时间均为北京时间</span></div>
        <span className="rounded-full bg-emerald-500/10 px-2.5 py-1 text-[10px] font-bold text-emerald-600 dark:text-emerald-400">RESET EVENT</span>
      </div>
      <div className="space-y-4 p-3.5">
        <div className="flex flex-wrap gap-x-10 gap-y-3">
          <TimeField label="宣布时间" value={reset.announcedAt} />
          <TimeField label="生效 / 到账时间" value={reset.effectiveAt} />
          {reset.expiresAt && <TimeField label="额度有效期至" value={reset.expiresAt} />}
        </div>
        <div>
          <div className="mb-2 flex items-end justify-between gap-3">
            <span className="text-xs text-[var(--muted)]">未来 24h 再次重置概率 · 社区估算</span>
            <strong className={`font-mono text-xl ${probability >= 50 ? "text-amber-500" : "text-emerald-500"}`}>~{probability}%</strong>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15">
            <div className={`h-full rounded-full ${probability >= 50 ? "bg-amber-500" : "bg-emerald-500"}`} style={{ width: `${probability}%` }} />
          </div>
          <p className="mt-2 text-xs leading-6 text-[var(--muted)]">判断依据：{reset.probabilityReason || "暂无公开判断依据"}</p>
        </div>
        {reset.resetNote && <div className="rounded-xl bg-[var(--surface-2)] p-3 text-xs leading-6"><strong>补充说明：</strong>{reset.resetNote}</div>}
      </div>
    </div>
  );
}

function TimeField({ label, value }: { label: string; value?: string }) {
  return <div><div className="mb-1 text-[11px] text-[var(--muted)]">{label}</div><div className="font-mono text-xs font-semibold">{formatBeijingDate(value)}</div></div>;
}

function PostCard({ post, onAction, onSelectAuthor, onToast }: {
  post: Post;
  onAction: (id: string) => void;
  onSelectAuthor: (handle: string) => void;
  onToast: (message: string) => void;
}) {
  const provider = PROVIDERS[post.provider] ?? { name: post.providerLabel || "其他", product: post.providerLabel || "其他", color: "text-gray-500" };
  const copyPost = async () => {
    const text = [post.author+" "+post.handle, post.timeVerified ? formatBeijingTime(post.publishedAt) : formatBeijingDate(post.publishedAt), post.originalText, post.summary].filter(Boolean).join("\n");
    try { await navigator.clipboard.writeText(text); onToast("已复制帖子内容"); }
    catch { onToast("复制失败，请检查浏览器剪贴板权限"); }
  };

  return (
    <article className={`border-b border-[var(--line)] px-4 py-4 transition hover:bg-[var(--hover)] ${post.category === "reset" ? `border-l-[3px] ${PROVIDER_BORDER[post.provider] ?? ""}` : ""}`}>
      <div className="flex gap-3">
        <button onClick={() => onSelectAuthor(post.handle)} aria-label={`筛选 ${post.author}`} className="h-fit rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500">
          <Avatar name={post.author} provider={post.provider} avatarUrl={post.avatarUrl} />
        </button>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-x-1.5 gap-y-1">
            <button onClick={() => onSelectAuthor(post.handle)} className="truncate text-sm font-extrabold hover:underline">{post.author}</button>
            <CheckCircle2 size={16} className={`shrink-0 ${post.sourceVerified ? "text-blue-500" : "text-[var(--muted)]"}`} />
            <span className="truncate font-mono text-xs text-[var(--muted)]">{post.handle}</span>
            <span className="text-xs text-[var(--muted)]">·</span>
            <time className="font-mono text-[11px] text-[var(--muted)]" dateTime={post.publishedAt}>{post.timeVerified ? formatBeijingTime(post.publishedAt) : formatBeijingDate(post.publishedAt)}</time>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold"><ProviderMark provider={post.provider} />{provider.product}</span>
            {!post.sourceVerified && <span className="rounded-full bg-amber-500/10 px-2.5 py-1 text-[10px] font-semibold text-amber-600 dark:text-amber-400">来源待核验</span>}
          </div>

          <p className="mt-3 text-[14px] leading-7">{post.summary}</p>
          <div className="mt-3 rounded-xl border border-[var(--line)] bg-[var(--surface-2)] px-3.5 py-3">
            <div className="text-xs leading-6 text-[var(--text)] opacity-80">{post.originalText}</div>
            {post.sourceNote && <div className="mt-2 border-t border-dashed border-[var(--line)] pt-2 text-[11px] leading-5 text-[var(--muted)]">{post.sourceNote}</div>}
          </div>

          {post.category === "reset" && <ResetDetails post={post} />}

          <div className="mt-4 flex max-w-[380px] items-center justify-between text-xs text-[var(--muted)]">
            <span className="inline-flex items-center gap-1.5"><Repeat2 size={18} />{post.reposts.toLocaleString()}</span>
            <span className="inline-flex items-center gap-1.5"><Heart size={18} />{post.likes.toLocaleString()}</span>
            <button onClick={() => onAction(post.id)} className={`inline-flex items-center gap-1.5 transition hover:text-blue-500 ${post.bookmarked ? "font-bold text-blue-500" : ""}`}><Bookmark size={18} fill={post.bookmarked ? "currentColor" : "none"} />{post.bookmarked ? "已收藏" : "收藏"}</button>
            <button onClick={copyPost} className="inline-flex items-center gap-1.5 transition hover:text-blue-500"><Copy size={18} />复制</button>
          </div>
        </div>
      </div>
    </article>
  );
}

function SidebarLink({ active, icon: Icon, label, count, onClick }: {
  active: boolean; icon: React.ElementType; label: string; count?: number; onClick: () => void;
}) {
  return (
    <button onClick={onClick} className={`flex w-full items-center justify-between rounded-full px-3.5 py-3 text-left transition hover:bg-[var(--hover)] ${active ? "font-extrabold" : "font-medium"}`}>
      <span className="flex items-center gap-4"><Icon size={22} className={active ? "text-blue-500" : ""} /><span className="hidden xl:inline text-[15px]">{label}</span></span>
      {!!count && <span className="hidden rounded-full bg-blue-500/10 px-2 py-0.5 text-[10px] font-bold text-blue-500 xl:inline">{count}</span>}
    </button>
  );
}

export default function ResetRadar() {
  const { mode, setMode, isDark } = useTheme();
  const { message: toast, show: showToast } = useToast();
  const [newUpdatedAt, setNewUpdatedAt] = useState("");
  const [dismissedFor, setDismissedFor] = useState("");
  // 概率驱动的色彩叙事：三家最高概率决定整站氛围 calm / watch / alert
  const maxProb = Math.max(STATUS.providers.google.probability24h, STATUS.providers.openai.probability24h, STATUS.providers.anthropic.probability24h);
  const tone = maxProb >= 75 ? "alert" : maxProb >= 50 ? "watch" : "calm";

  // 刷新后提示：经提示条点“立即刷新”会先写 sessionStorage，加载后弹一次确认
  useEffect(() => {
    try {
      if (sessionStorage.getItem("resetradar-just-refreshed") === "1") {
        sessionStorage.removeItem("resetradar-just-refreshed");
        showToast(`已更新到最新数据（更新于 ${formatBeijingTime(STATUS.updatedAt).slice(11, 16)}）`);
      }
    } catch { /* 存储不可用时静默跳过 */ }
  }, [showToast]);

  // 检测数据刷新：每 10 秒拉一次 data/status.json，updatedAt 变了就提示用户刷新
  useEffect(() => {
    let stopped = false;
    const checkForUpdate = async () => {
      if (document.hidden) return;
      try {
        const res = await fetch(`${import.meta.env.BASE_URL}data/status.json?t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { updatedAt?: string };
        if (!stopped && data.updatedAt && data.updatedAt !== STATUS.updatedAt) {
          setNewUpdatedAt(data.updatedAt);
        }
      } catch { /* 检测失败时静默跳过，下轮再试 */ }
    };
    checkForUpdate();
    const timer = window.setInterval(checkForUpdate, 10_000);
    const onVisible = () => { if (!document.hidden) checkForUpdate(); };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      stopped = true;
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  const refreshNow = useCallback(() => {
    try { sessionStorage.setItem("resetradar-just-refreshed", "1"); } catch { /* 存储不可用时静默跳过 */ }
    window.location.reload();
  }, []);
  const [posts, setPosts] = useState<Post[]>(INITIAL_POSTS);
  const [activeNav, setActiveNav] = useState<NavKey>("feed");
  const [selectedHandle, setSelectedHandle] = useState("");
  const [query, setQuery] = useState("");
  const [followed, setFollowed] = useState<Record<string, boolean>>(
    Object.fromEntries(PEOPLE.map((person) => [person.handle, true]))
  );
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    document.documentElement.classList.toggle("dark", isDark);
    document.documentElement.dataset.theme = isDark ? "dark" : "light";
    document.documentElement.dataset.tone = tone;
  }, [isDark, tone]);

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const alertCount = useMemo(() => posts.filter((post) => post.category === "reset").length, [posts]);

  const visiblePosts = useMemo(() => posts
    .filter((post) => activeNav !== "bookmarks" || post.bookmarked)
    .filter((post) => !selectedHandle || post.handle === selectedHandle)
    .filter((post) => {
      const haystack = [post.author, post.handle, post.providerLabel, post.summary, post.originalText, post.sourceNote].join(" ").toLowerCase();
      return haystack.includes(query.trim().toLowerCase());
    })
    .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime()),
  [posts, activeNav, selectedHandle, query]);

  const toggleAction = useCallback((id: string) => {
    setPosts((current) => current.map((post) => post.id === id ? { ...post, bookmarked: !post.bookmarked } : post));
    showToast("收藏状态已更新");
  }, [showToast]);

  const copyBriefing = async () => {
    const lines = [
      `ChatGPT、Claude、Gemini 额度重置快讯 · ${formatBeijingTime(now.toISOString())}（北京时间）`,
      ...(["google", "openai", "anthropic"] as Provider[]).map((key) => {
        const st = STATUS.providers[key];
        return `${PROVIDERS[key].product}：${st.summary}；24h 再重置概率约 ${st.probability24h}%（社区估算）`;
      }),
      "说明：重置概率为社区估算，不代表官方承诺。",
    ];
    try { await navigator.clipboard.writeText(lines.join("\n")); showToast("已复制最新快讯"); }
    catch { showToast("复制失败，请检查剪贴板权限"); }
  };

  const selectNav = (nav: NavKey) => {
    setActiveNav(nav);
    if (nav !== "bookmarks") setSelectedHandle("");
  };

  return (
    <div className="min-h-screen bg-[var(--page)] text-[var(--text)] antialiased" data-tone={tone}>
      <style>{`
        :root{--page:#fff;--surface:#fff;--surface-2:#f7f9fa;--text:#0f1419;--muted:#687782;--line:#e8edf0;--hover:#f7f9fa}
        :root[data-theme="dark"]{--page:#000;--surface:#000;--surface-2:#16181c;--text:#e7e9ea;--muted:#858d93;--line:#2f3336;--hover:#101214;color-scheme:dark}
        *{box-sizing:border-box}
        .hero-glow{background:linear-gradient(180deg,rgba(29,155,240,.07),transparent 70%)}
        :root[data-theme="dark"] .hero-glow{background:linear-gradient(180deg,rgba(29,155,240,.12),transparent 70%)}
        :root[data-tone="watch"] .hero-glow{background:linear-gradient(180deg,rgba(245,158,11,.10),transparent 70%)}
        :root[data-tone="alert"] .hero-glow{background:linear-gradient(180deg,rgba(245,158,11,.16),transparent 70%)}
        :root[data-theme="dark"][data-tone="watch"] .hero-glow{background:linear-gradient(180deg,rgba(245,158,11,.14),transparent 70%)}
        :root[data-theme="dark"][data-tone="alert"] .hero-glow{background:linear-gradient(180deg,rgba(245,158,11,.20),transparent 70%)}
        .tone-pulse{animation:tone-breathe 2.4s ease-in-out infinite}
        @keyframes tone-breathe{0%,100%{opacity:.35}50%{opacity:1}}
        .reveal{opacity:0;transform:translateY(12px);transition:opacity .5s ease-out,transform .5s ease-out}
        .reveal.is-visible{opacity:1;transform:none}
        .radar-parallax{position:absolute;inset:0;overflow:hidden;pointer-events:none}
        .radar-sweep{position:absolute;right:-70px;top:-150px;width:340px;height:340px;border-radius:50%;background:conic-gradient(from 0deg,rgba(29,155,240,.08),transparent 100deg);-webkit-mask:radial-gradient(circle,#000 0%,transparent 68%);mask:radial-gradient(circle,#000 0%,transparent 68%);animation:radar-spin 60s linear infinite}
        @keyframes radar-spin{to{transform:rotate(360deg)}}
        .signal-dot{position:absolute;top:12px;right:12px;width:8px;height:8px;border-radius:9999px}
        .signal-dot::after{content:"";position:absolute;inset:0;border-radius:9999px;background:inherit;animation:signal-ping 2.4s ease-out infinite}
        @keyframes signal-ping{0%{transform:scale(1);opacity:.7}70%,100%{transform:scale(2.6);opacity:0}}
        .postmark{width:76px;height:76px;border-radius:9999px;border:2px solid #1d9bf0;color:#1d9bf0;display:grid;place-items:center;transform:rotate(-8deg);box-shadow:inset 0 0 0 3px var(--surface-2),inset 0 0 0 5px rgba(29,155,240,.4)}
        @media (prefers-reduced-motion: reduce){.tone-pulse{animation:none}.reveal{opacity:1;transform:none;transition:none}.radar-sweep{animation:none}.signal-dot::after{animation:none}}
      `}</style>

      {toast && <div role="status" className="fixed bottom-20 left-1/2 z-50 -translate-x-1/2 sm:bottom-5 rounded-full bg-[#1d9bf0] px-4 py-2.5 text-xs font-semibold text-white shadow-xl">{toast}</div>}

      {newUpdatedAt && newUpdatedAt !== dismissedFor && (
        <div role="alert" className="fixed inset-x-0 top-3 z-50 mx-auto flex w-[calc(100%-2rem)] max-w-lg items-center gap-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] px-5 py-4 shadow-2xl sm:top-4">
          <div className="min-w-0 flex-1">
            <div className="text-base font-extrabold">检测到新数据</div>
            <div className="mt-0.5 truncate text-sm text-[var(--muted)]">数据已更新，点击刷新查看最新动态</div>
          </div>
          <button onClick={refreshNow} className="shrink-0 rounded-full bg-blue-500 px-4 py-2.5 text-sm font-bold text-white transition hover:bg-blue-600">立即刷新</button>
          <button onClick={() => setDismissedFor(newUpdatedAt)} aria-label="稍后提醒" className="shrink-0 rounded-full p-2 text-[var(--muted)] transition hover:bg-[var(--hover)]"><X size={18} /></button>
        </div>
      )}

      <div className="mx-auto flex max-w-[1320px] justify-center">
        {/* Left navigation */}
        <aside className="sticky top-0 hidden h-screen w-[76px] shrink-0 flex-col justify-between border-r border-[var(--line)] px-2 py-4 sm:flex xl:w-[250px] xl:px-4">
          <div>
            <div className="mb-7 flex items-center gap-3 px-3">
              <img src={`${import.meta.env.BASE_URL}logo.png`} alt="ResetRadar 标志" className="h-9 w-9 shrink-0 rounded-[10px]" />
              <div className="hidden xl:block"><div className="text-lg font-black tracking-tight">ResetRadar</div><div className="text-[11px] text-[var(--muted)]">ChatGPT、Claude、Gemini 额度重置追踪</div></div>
            </div>
            <nav className="space-y-1">
              <SidebarLink active={activeNav === "feed"} icon={Radio} label="实时监测流" count={alertCount} onClick={() => selectNav("feed")} />
              <SidebarLink active={activeNav === "people"} icon={Users} label="关键人物雷达" count={PEOPLE.length} onClick={() => selectNav("people")} />
              <SidebarLink active={activeNav === "probability"} icon={TrendingUp} label="24h 重置概率" onClick={() => selectNav("probability")} />
              <SidebarLink active={activeNav === "history"} icon={CalendarDays} label="重置日历" onClick={() => selectNav("history")} />
              <SidebarLink active={activeNav === "bookmarks"} icon={Bookmark} label="已收藏情报" onClick={() => selectNav("bookmarks")} />
            </nav>
            <div className="mt-6 hidden rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3.5 xl:block">
              <div className="mb-2 text-[11px] font-bold text-[var(--muted)]">ChatGPT、Claude、Gemini · 24h 概率</div>
              {(["google", "openai", "anthropic"] as Provider[]).map((key) => (
                <div key={key} className="flex w-full items-center gap-2 py-1.5">
                  <ProviderMark provider={key} small />
                  <span className="flex-1 truncate text-[11px] font-semibold">{PROVIDERS[key].name}</span>
                  <span className="font-mono text-[11px] font-bold text-emerald-500">~{STATUS.providers[key].probability24h}%</span>
                </div>
              ))}
            </div>
          </div>
          <div className="hidden space-y-3 xl:block">
            <div className="px-2 text-[11px] font-semibold text-[var(--muted)]">外观模式</div>
            <ThemeControl mode={mode} onChange={setMode} compact />
            <div className="px-2 text-[10px] leading-5 text-[var(--muted)]">所有时间统一显示北京时间 UTC+8。概率为社区估算。</div>
          </div>
        </aside>

        {/* Main column */}
        <main className="min-h-screen w-full min-w-0 max-w-[650px] border-r border-[var(--line)] pb-16 sm:pb-0">
          <header className="sticky top-0 z-30 border-b border-[var(--line)] bg-[var(--page)]/85 backdrop-blur-xl">
            <div className="flex items-center justify-between gap-3 px-4 py-3.5">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-1"><h1 className="text-[15px] font-extrabold leading-snug sm:text-lg">ChatGPT、Claude、Gemini 额度重置追踪</h1><span className="inline-flex shrink-0 items-center whitespace-nowrap rounded-full bg-[var(--surface-2)] px-2 py-1 text-[10px] font-semibold text-[var(--muted)]">{`更新于 ${formatBeijingTime(STATUS.updatedAt).slice(11, 16)}`}</span></div>
                <p className="mt-1 font-mono text-[10px] text-[var(--muted)]">{`${formatBeijingTime(now.toISOString())} BJT`}</p>
              </div>
              <div className="flex items-center gap-2">
                <button onClick={() => setMode(mode === "system" ? "light" : mode === "light" ? "dark" : "system")} title={`外观：${mode === "system" ? "跟随系统" : mode === "light" ? "浅色" : "深色"}`} className="rounded-full p-2 text-[var(--muted)] transition hover:bg-[var(--hover)] hover:text-blue-500 xl:hidden">{mode === "system" ? <Monitor size={18} /> : mode === "light" ? <Sun size={18} /> : <Moon size={18} />}</button>
                <button onClick={copyBriefing} title="复制额度重置快讯" className="flex items-center gap-1.5 rounded-full border border-[var(--line)] px-3 py-2 text-xs font-semibold transition hover:bg-[var(--hover)]"><Copy size={16} /><span className="hidden sm:inline">快讯</span></button>
              </div>
            </div>

          </header>

          {activeNav === "feed" && <OverviewCards flashKey={newUpdatedAt} />}

          {activeNav === "feed" && <div className="px-4 pt-4 lg:hidden"><SubscribeCard /></div>}

          {activeNav === "feed" || activeNav === "bookmarks" ? (
            <>
              <div className="border-b border-[var(--line)] px-4 py-3">
                {selectedHandle && <button onClick={() => setSelectedHandle("")} className="mb-2.5 inline-flex items-center gap-1 rounded-full bg-blue-500/10 px-3 py-1.5 text-[11px] font-semibold text-blue-500">账号：{selectedHandle}<X size={14} /></button>}
                <div className="relative"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-[var(--muted)]" /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="搜索帖子、人物、模型或关键词" className="w-full rounded-full bg-[var(--surface-2)] py-2.5 pl-9 pr-9 text-xs outline-none ring-0 placeholder:text-[var(--muted)] focus:ring-1 focus:ring-blue-500" />{query && <button onClick={() => setQuery("")} className="absolute right-3 top-1/2 -translate-y-1/2 text-[var(--muted)]"><X size={16} /></button>}</div>
              </div>
              <Reveal className="px-4 py-3">
                <SectionEyebrow no={activeNav === "bookmarks" ? "05" : "01"} label={activeNav === "bookmarks" ? "SAVED" : "LIVE FEED"} />
                <h2 className="font-display text-sm font-extrabold">{activeNav === "bookmarks" ? "已收藏情报" : "最新动态"}</h2>
              </Reveal>
              {visiblePosts.length ? visiblePosts.map((post) => <PostCard key={post.id} post={post} onAction={toggleAction} onSelectAuthor={(handle) => { setSelectedHandle(handle); setActiveNav("feed"); }} onToast={showToast} />) : <EmptyState title="暂无最新帖子 / 重置事件" description="没有符合的内容，试试清除搜索词。" onClear={() => { setQuery(""); setSelectedHandle(""); }} />}
            </>
          ) : null}

          {activeNav === "people" && <PeopleView followed={followed} onToggle={(handle) => setFollowed((current) => ({ ...current, [handle]: !current[handle] }))} onSelect={(handle) => { setSelectedHandle(handle); setActiveNav("feed"); }} />}
          {activeNav === "probability" && <ProbabilityView />}
          {activeNav === "history" && <HistoryView />}
        </main>

        {/* Right rail */}
        <aside className="hidden w-[340px] shrink-0 space-y-4 px-5 py-4 lg:block">
          <div className="sticky top-4 space-y-4">
            <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
              <div className="mb-3"><h3 className="text-sm font-extrabold">ChatGPT、Claude、Gemini 状态</h3></div>
              {(["google", "openai", "anthropic"] as Provider[]).map((key) => {
                const st = STATUS.providers[key];
                return <div key={key} className="-mx-2 flex w-full items-center gap-3 rounded-lg border-b border-[var(--line)] px-2 py-3 last:border-0">
                  <ProviderMark provider={key} />
                  <span className="min-w-0 flex-1"><span className="block text-xs font-bold">{PROVIDERS[key].product}</span><span className="mt-1 block truncate text-[10px] text-[var(--muted)]">{`最近重置 ${formatBeijingDate(st.lastResetAt)}`}</span></span>
                  <span className="text-xs font-bold text-emerald-500">{"~" + st.probability24h + "%"}</span>
                </div>;
              })}
            </div>
            <SubscribeCard />
          </div>
        </aside>
      </div>

      {/* Mobile bottom navigation */}
      <nav className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--line)] bg-[var(--page)]/95 px-1 py-2 backdrop-blur-xl sm:hidden">
        {([{ id: "feed" as const, Icon: Radio, label: "动态" }, { id: "people" as const, Icon: Users, label: "人物" }, { id: "probability" as const, Icon: TrendingUp, label: "概率" }, { id: "history" as const, Icon: CalendarDays, label: "日历" }, { id: "bookmarks" as const, Icon: Bookmark, label: "收藏" }]).map(({ id, Icon, label }) => <button key={id} onClick={() => selectNav(id)} className={`flex flex-col items-center gap-1 py-1 text-[10px] font-semibold ${activeNav === id ? "text-blue-500" : "text-[var(--muted)]"}`}><Icon size={22} /><span>{label}</span></button>)}
      </nav>
    </div>
  );
}

function SubscribeCard() {
  const [email, setEmail] = useState("");
  const [state, setState] = useState<"idle" | "sending" | "done" | "error">("idle");
  const [already, setAlready] = useState(false);
  const submit = async () => {
    const value = email.trim();
    if (!value || state === "sending") return;
    setState("sending");
    try {
      const r = await fetch("https://resetradar-subscribe.web-miaosha.workers.dev/subscribe", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email: value }) });
      const d = await r.json();
      if (d && d.ok) { setAlready(!!d.already); setState("done"); } else { setState("error"); }
    } catch { setState("error"); }
  };
  return (
    <div className="rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-4">
      <div className="mb-2 flex items-center gap-2"><Mail size={15} className="text-blue-500" /><h3 className="text-sm font-extrabold">重置邮件提醒</h3></div>
      <p className="text-xs leading-5 text-[var(--muted)]">任一家 24h 重置概率达到 75% 时，第一时间发邮件提醒你，提前安排额度，别让订阅费白白作废。</p>
      {state === "done" ? (
        <div className="mt-3 rounded-2xl border border-[var(--line)] bg-[var(--surface)] p-4 text-center">
          <div className="postmark mx-auto">
            <span className="text-center leading-none"><span className="block text-xl font-black">✓</span><span className="mt-1 block text-[7px] font-bold tracking-[0.18em]">RADAR</span></span>
          </div>
          <p className="font-display mt-3 text-sm font-extrabold">已接住，概率到 75% 就写信给你。</p>
          <p className="mt-1.5 text-[11px] leading-5 text-[var(--muted)]">{already ? "这个邮箱已经订阅过了" : "还差一步：确认邮件已经发到你的邮箱，点里面的确认链接才算订阅成功（链接 24 小时有效）"}</p>
        </div>
      ) : (
        <>
          <div className="mt-3 flex gap-2">
            <input type="email" value={email} onChange={(e) => { setEmail(e.target.value); if (state === "error") setState("idle"); }} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} placeholder="你的邮箱" className="min-w-0 flex-1 rounded-full bg-[var(--page)] px-3 py-2 text-xs outline-none placeholder:text-[var(--muted)] focus:ring-1 focus:ring-blue-500" />
            <button onClick={submit} disabled={state === "sending"} className="shrink-0 rounded-full bg-blue-500 px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-600 disabled:opacity-60">{state === "sending" ? "提交中" : "订阅"}</button>
          </div>
          {state === "error" && <p className="mt-2 text-[11px] text-red-500">订阅没成功，检查一下邮箱格式再试</p>}
          <p className="mt-2 text-[10px] text-[var(--muted)]">订阅需邮箱确认，防止乱填；不发广告，每封提醒都带一键退订链接。</p>
        </>
      )}
    </div>
  );
}

function OverviewCards({ flashKey }: { flashKey: string }) {
  const nextUpdate = formatBeijingTime(new Date(new Date(STATUS.updatedAt).getTime() + 1 * 3600 * 1000).toISOString());
  const maxProb = Math.max(STATUS.providers.google.probability24h, STATUS.providers.openai.probability24h, STATUS.providers.anthropic.probability24h);
  const headline = maxProb >= 75 ? "快重置了，先把额度蹬完。" : maxProb >= 50 ? "有人快重置了，盯紧一点。" : "额度还稳，慢慢用。";
  // 雷达扫描层视差：随滚动微移 ≤24px，rAF 节流；减弱动效偏好下静止
  const parallaxRef = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = parallaxRef.current;
        if (!el) return;
        el.style.transform = `translateY(${Math.min(24, Math.max(0, window.scrollY * 0.1))}px)`;
      });
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => { window.removeEventListener("scroll", onScroll); cancelAnimationFrame(raf); };
  }, []);
  return (
    <section className="hero-glow relative border-b border-[var(--line)] px-4 pb-3 pt-4">
      <span ref={parallaxRef} aria-hidden className="radar-parallax"><span className="radar-sweep" /></span>
      {maxProb >= 75 && <span aria-hidden className="tone-pulse absolute inset-x-0 top-0 h-[2px] bg-amber-500" />}
      <h2 className="font-display text-[22px] font-black leading-snug tracking-tight sm:text-2xl">{headline}</h2>
      <div className="mb-2.5 mt-1.5 flex items-center justify-between gap-2">
        <span className="text-xs font-bold text-[var(--muted)]">24h 重置概率</span>
        <span className="shrink-0 text-[10px] text-[var(--muted)]">{`更新于 ${formatBeijingTime(STATUS.updatedAt)}`}</span>
      </div>
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {(["google", "openai", "anthropic"] as Provider[]).map((key) => (
          <HeroCard key={key} provider={key} flashKey={flashKey} />
        ))}
      </div>
      <p className="mt-2 text-[10px] leading-4 text-[var(--muted)]">{`社区估算 · 每小时更新，下一次约 ${nextUpdate.slice(11, 16)}`}</p>
    </section>
  );
}

function HeroCard({ provider, flashKey }: { provider: Provider; flashKey: string }) {
  const st = STATUS.providers[provider];
  const value = useCountUp(st.probability24h);
  const tone = probToneClass(st.probability24h);
  return (
    <div className="relative rounded-2xl border border-[var(--line)] bg-[var(--surface-2)] p-3">
      {/* 信号脉冲点：厂商色圆点 + 扩散环，表示正在监测；数据更新时 key 变化，动画重启动闪一次 */}
      <span aria-hidden key={flashKey} className="signal-dot" style={{ backgroundColor: PROVIDER_DOT[provider] }} />
      <span className="flex items-center gap-1.5"><ProviderMark provider={provider} /><span className="truncate text-[11px] font-bold">{PROVIDERS[provider].name}</span></span>
      <span className={`font-display mt-2 block text-[48px] font-black leading-none sm:text-[64px] ${tone.text}`}>~{value}%</span>
      <span className="mt-2 block h-[6px] overflow-hidden rounded-full bg-black/10 dark:bg-white/15"><span className={`block h-full rounded-full ${tone.bar}`} style={{ width: `${st.probability24h}%` }} /></span>
      <span className="mt-2 line-clamp-2 min-h-8 text-[10px] leading-4 text-[var(--muted)]">{st.summary}</span>
      <span className="mt-1.5 block truncate text-[9px] text-[var(--muted)]">最近重置 {st.lastResetAt.slice(5, 10)}</span>
    </div>
  );
}

function EmptyState({ title, description, onClear }: { title: string; description: string; onClear: () => void }) {
  return <div className="px-6 py-16 text-center"><Sparkles size={30} className="mx-auto mb-3 text-blue-500" /><h3 className="text-sm font-extrabold">{title}</h3><p className="mx-auto mt-2 max-w-xs text-xs leading-6 text-[var(--muted)]">{description}</p><button onClick={onClear} className="mt-4 rounded-full border border-[var(--line)] px-4 py-2 text-xs font-semibold hover:bg-[var(--hover)]">清除筛选</button></div>;
}

function PeopleView({ followed, onToggle, onSelect }: { followed: Record<string, boolean>; onToggle: (handle: string) => void; onSelect: (handle: string) => void }) {
  return <section className="p-4"><Reveal><SectionEyebrow no="02" label="PEOPLE RADAR" /><h2 className="font-display text-base font-extrabold">关键人物雷达</h2><p className="mt-1 text-xs text-[var(--muted)]">点击人物查看其动态。</p></Reveal><div className="mt-4 grid gap-2.5 sm:grid-cols-2">{PEOPLE.map((person) => <div key={person.handle} className="flex items-center gap-3 rounded-2xl border border-[var(--line)] p-3"><button onClick={() => onSelect(person.handle)} className="flex min-w-0 flex-1 items-center gap-3 text-left"><Avatar name={person.name} provider={person.provider} avatarUrl={person.avatarUrl} /><span className="min-w-0"><span className="block truncate text-xs font-bold">{person.name}</span><span className="mt-0.5 block truncate font-mono text-[10px] text-[var(--muted)]">{person.handle}</span><span className="mt-1 block truncate text-[10px] text-[var(--muted)]">{person.role}</span></span></button><button onClick={() => onToggle(person.handle)} className={`shrink-0 rounded-full border px-3 py-1.5 text-[10px] font-bold ${followed[person.handle] ? "border-[var(--line)] text-[var(--muted)]" : "border-blue-500 bg-blue-500 text-white"}`}>{followed[person.handle] ? "已关注" : "关注"}</button></div>)}</div></section>;
}

function ProbabilityView() {
  const items = (["openai", "google", "anthropic"] as Provider[]).map((provider) => ({ provider, st: STATUS.providers[provider] }));
  return <section className="space-y-3 p-4"><Reveal><SectionEyebrow no="03" label="PROBABILITY" /><div><h2 className="font-display text-base font-extrabold">24h 重置概率</h2><p className="mt-1 text-xs leading-5 text-[var(--muted)]">{`社区估算，不代表官方承诺 · 更新于 ${formatBeijingTime(STATUS.updatedAt)}`}</p></div></Reveal><ResetJourney />{items.map(({ provider, st }) => {
    const tone = probToneClass(st.probability24h);
    return <Reveal key={provider}><div className="rounded-2xl border border-[var(--line)] p-4"><div className="flex items-center gap-2"><ProviderMark provider={provider} /><strong className="flex-1 text-sm">{PROVIDERS[provider].product}</strong><strong className={`font-display text-lg ${tone.text}`}>~{st.probability24h}%</strong></div><div className="mt-3 h-1.5 overflow-hidden rounded-full bg-black/10 dark:bg-white/15"><div className={`h-full rounded-full ${tone.bar}`} style={{ width: `${st.probability24h}%` }} /></div><p className="mt-3 text-xs font-semibold leading-6">{st.summary}</p><p className="mt-1 text-xs leading-6 text-[var(--muted)]">判断依据：{st.probabilityReason}</p><p className="mt-1 text-[11px] leading-5 text-[var(--muted)]">最近一次重置：{st.lastResetTitle} · {formatBeijingDate(st.lastResetAt)}</p></div></Reveal>;
  })}</section>;
}

function HistoryView() {
  const todayKey = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Shanghai" });

  const eventsByDay = useMemo(() => {
    const map = new Map<string, typeof HISTORY>();
    for (const event of HISTORY) {
      const day = event.at.slice(0, 10);
      map.set(day, [...(map.get(day) ?? []), event]);
    }
    return map;
  }, []);

  const firstDataKey = useMemo(() => HISTORY.reduce((min, e) => (e.at.slice(0, 10) < min ? e.at.slice(0, 10) : min), HISTORY[0].at.slice(0, 10)), []);
  const latestEventKey = useMemo(() => [...eventsByDay.keys()].filter((k) => k <= todayKey).sort().pop() ?? todayKey, [eventsByDay, todayKey]);
  const [selected, setSelected] = useState(latestEventKey);

  // GitHub-style heatmap: columns = weeks, rows = Mon..Sun (Beijing dates)
  const WEEKS = 20;
  const [ty, tm, td] = todayKey.split("-").map(Number);
  const todayDate = new Date(Date.UTC(ty, tm - 1, td));
  const dowMon = (todayDate.getUTCDay() + 6) % 7;
  const endSunday = new Date(todayDate.getTime() + (6 - dowMon) * 86400000);
  const startMonday = new Date(endSunday.getTime() - (WEEKS * 7 - 1) * 86400000);
  const keyOf = (d: Date) => d.toISOString().slice(0, 10);
  const allWeeks: { key: string; future: boolean }[][] = [];
  for (let w = 0; w < WEEKS; w++) {
    const col: { key: string; future: boolean }[] = [];
    for (let r = 0; r < 7; r++) {
      const d = new Date(startMonday.getTime() + (w * 7 + r) * 86400000);
      const key = keyOf(d);
      col.push({ key, future: key > todayKey });
    }
    allWeeks.push(col);
  }
  const levelOf = (count: number) => (count >= 4 ? 4 : count);
  const LEVEL_BG = ["rgba(128,128,128,0.22)", "rgba(29,155,240,0.4)", "rgba(29,155,240,0.65)", "rgba(29,155,240,0.85)", "rgba(29,155,240,1)"];
  const totalResets = HISTORY.length;
  const busiest = [...eventsByDay.entries()].sort((a, b) => b[1].length - a[1].length)[0];

  const renderCell = (cellDay: { key: string; future: boolean }, style: React.CSSProperties, className: string) => {
    const noData = cellDay.key < firstDataKey;
    const events = eventsByDay.get(cellDay.key) ?? [];
    const count = events.length;
    const providers = [...new Set(events.map((e) => e.provider))];
    const isSelected = cellDay.key === selected;
    const isToday = cellDay.key === todayKey;
    const tip = noData
      ? `${cellDay.key} · 未收录（本站自 ${firstDataKey} 起记录）`
      : count
        ? `${cellDay.key} · ${count} 次重置（${providers.map((pr) => PROVIDERS[pr].name).join("、")}）`
        : `${cellDay.key} · 无重置`;
    return (
      <button key={cellDay.key} title={tip} aria-label={tip} disabled={cellDay.future} onClick={() => setSelected(cellDay.key)}
        className={`${className} ${cellDay.future ? "opacity-30" : "hover:ring-1 hover:ring-[var(--muted)] active:scale-95"} ${isSelected ? "ring-2 ring-[#1d9bf0]" : ""} ${isToday && !isSelected ? "ring-1 ring-[var(--muted)]" : ""}`}
        style={{ ...style, backgroundColor: LEVEL_BG[levelOf(count)] }} />
    );
  };

  const monthLabelsOf = (cols: typeof allWeeks) => cols.map((col, i) => {
    const m = Number(col[0].key.slice(5, 7));
    if (i === 0) return m;
    const prev = Number(cols[i - 1][0].key.slice(5, 7));
    return m !== prev ? m : null;
  });

  // Desktop: fluid grid that fills the card width
  const renderFluid = (cols: typeof allWeeks) => (
    <div>
      <div className="flex" style={{ marginLeft: 32, gap: 4 }}>
        {monthLabelsOf(cols).map((m, i) => <div key={i} className="min-w-0 flex-1 text-[11px] leading-5 text-[var(--muted)]"><span className="whitespace-nowrap">{m ? `${m}月` : ""}</span></div>)}
      </div>
      <div className="flex items-stretch" style={{ gap: 8 }}>
        <div className="grid w-6 shrink-0 text-[11px] text-[var(--muted)]" style={{ gridTemplateRows: "repeat(7, 1fr)", gap: 4 }}>
          {["一", "", "三", "", "五", "", "日"].map((w, i) => <div key={i} className="flex items-center">{w}</div>)}
        </div>
        <div className="grid flex-1" style={{ gridTemplateRows: "repeat(7, auto)", gridAutoFlow: "column", gridAutoColumns: "1fr", gap: 4 }}>
          {cols.flatMap((col) => col.map((cellDay) => renderCell(cellDay, {}, "aspect-square w-full rounded-[4px] transition")))}
        </div>
      </div>
    </div>
  );

  const selectedEvents = (eventsByDay.get(selected) ?? []).slice().sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());
  const sortedHistory = HISTORY.slice().sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime());

  return (
    <section className="p-4">
      <Reveal><SectionEyebrow no="04" label="RESET CALENDAR" /><h2 className="font-display text-base font-extrabold">重置日历</h2></Reveal>
      <p className="mt-1 text-xs text-[var(--muted)]">仿 GitHub 贡献图的热力日历：每格是一天，颜色越深表示三家当天重置次数越多。点击格子查看当天详情。{`本站自 ${firstDataKey} 起收录，此前日期为未收录状态。`}所有时间统一为北京时间 UTC+8。</p>

      <div className="mt-4 rounded-2xl border border-[var(--line)] p-3">
        <div className="sm:hidden">{renderFluid(allWeeks.slice(-12))}</div>
        <div className="hidden sm:block">{renderFluid(allWeeks)}</div>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[10px] text-[var(--muted)]">{`共收录 ${totalResets} 次重置${busiest ? ` · 最多的一天 ${busiest[0]}（${busiest[1].length} 次）` : ""}`}</span>
          <span className="flex items-center gap-1 text-[10px] text-[var(--muted)]">少 {LEVEL_BG.map((bg, i) => <span key={i} className="inline-block h-[10px] w-[10px] rounded-[2px]" style={{ backgroundColor: bg }} />)} 多</span>
        </div>
      </div>

      <div className="mt-4">
        <h3 className="text-sm font-extrabold">{selected} 的重置事件</h3>
        {selectedEvents.length ? (
          <div className="mt-2 space-y-2">
            {selectedEvents.map((event) => (
              <div key={`${event.provider}-${event.at}`} className={`rounded-2xl border border-[var(--line)] border-l-[3px] ${PROVIDER_BORDER[event.provider]} p-3`}>
                <div className="flex items-center gap-2"><ProviderMark provider={event.provider} small /><span className="text-xs font-bold">{event.title}</span><span className="ml-auto shrink-0 font-mono text-[10px] text-[var(--muted)]">{formatBeijingDate(event.at)}</span></div>
                <p className="mt-1.5 text-xs leading-5 text-[var(--muted)]">{event.detail}</p>
              </div>
            ))}
          </div>
        ) : <div className="mt-2 flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--line)] py-4 text-center"><CalendarDays size={20} className="text-[var(--muted)]" /><p className="text-xs text-[var(--muted)]">{selected < firstDataKey ? `这一天尚未收录（本站自 ${firstDataKey} 起记录）` : "这一天没有重置记录"}</p></div>}
      </div>

      <h3 className="mt-6 text-sm font-extrabold">全部重置历史</h3>
      <div className="relative mt-4 space-y-5 border-l-2 border-[var(--muted)]/30 pl-5">
        {sortedHistory.map((event) => <div key={`${event.provider}-${event.at}`} className="relative"><span className="absolute -left-[26px] top-1 h-3 w-3 rounded-full bg-blue-500 ring-4 ring-[var(--page)]" /><div className="flex flex-wrap items-center gap-2"><span className="font-mono text-[11px] font-bold text-blue-500">{formatBeijingDate(event.at)}</span><ProviderMark provider={event.provider} /></div><h4 className="mt-1 text-sm font-bold">{event.title}</h4><p className="mt-1 text-xs leading-6 text-[var(--muted)]">{event.detail}</p></div>)}
      </div>
    </section>
  );
}
