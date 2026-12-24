import { createContext, useContext, useEffect, useRef, useState } from "react";
import { IDEAS, SCAN_POOL, defaultEngine, nowTime, stepCap } from "./data.js";
import { AGENTS, CODE_ONLY, MILESTONES, PROJECTS, TASK_ENGINES, TASK_KINDS, buildTasks, defaultBrief, depsMet, makeShots, milestone, taskDoneCost, taskKind } from "./project.js";
import { DEFAULTS, PROVIDERS, slugify } from "./providers.js";
import { TOOLS } from "./tools.js";

const DEFAULT_TOOL = "remotion-k8s";

const StoreContext = createContext(null);

export function StoreProvider({ initial = {}, children }) {
  const [ideas, setIdeas] = useState(initial.ideas ?? IDEAS);
  const [projects, setProjects] = useState(initial.projects ?? PROJECTS);
  const [providers, setProviders] = useState(initial.providers ?? PROVIDERS);
  const [defaults, setDefaults] = useState(initial.defaults ?? DEFAULTS);
  const [tools, setTools] = useState(initial.tools ?? TOOLS);
  const toolsRef = useRef(tools);
  toolsRef.current = tools;

  const projectsRef = useRef(projects);
  projectsRef.current = projects;
  const providersRef = useRef(providers);
  providersRef.current = providers;
  const defaultsRef = useRef(defaults);
  defaultsRef.current = defaults;

  // Giữ trạng thái khi artifact được cập nhật phiên bản mới (không có API key nào trong đây)
  const snapshot = useRef();
  snapshot.current = { ideas, projects, providers, defaults, tools };
  useEffect(() => {
    window.claude?.hot?.snapshot?.(() => snapshot.current);
  }, []);

  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));

  // ---------------- Dự án ----------------
  // Mô phỏng Đạo diễn: giao mọi task đủ đầu vào, task xong thì xét mốc khoá; mốc "human" dừng chờ người.
  const updateProject = (id, fn) => setProjects((ps) => ps.map((p) => (p.id === id ? fn(p) : p)));
  const getProject = (id) => projectsRef.current.find((p) => p.id === id);
  const isCancelled = (id) => getProject(id)?.status === "cancelled";
  const addActivity = (p, agent, text) => ({ ...p, activity: [...p.activity, { t: nowTime(), agent, text }] });
  const patchTask = (p, kind, patch) => ({ ...p, tasks: p.tasks.map((t) => (t.kind === kind ? { ...t, ...patch } : t)) });
  const defaultEngineOf = (key) => defaultsRef.current[key]?.engine ?? defaultEngine(key);
  // Model mặc định chỉ áp dụng khi cùng cách làm (model ảnh không dùng được cho chế độ code và ngược lại)
  const defaultModel = (key, engine = defaultEngineOf(key)) => {
    const d = defaultsRef.current[key];
    if (!stepCap(key, engine) || !d) return null;
    return (d.engine ?? defaultEngine(key)) === engine ? d.model || null : null;
  };
  const taskDefaults = (k) => {
    const engine = CODE_ONLY.includes(k.kind) ? "code" : TASK_ENGINES[k.kind] ? defaultEngineOf(k.stepKey) : "ai";
    return { engine, model: defaultModel(k.stepKey, engine), tool: engine === "code" ? defaultsRef.current[k.stepKey]?.tool || DEFAULT_TOOL : null };
  };

  // Khoá các mốc đã đủ task; trả về project mới
  const settleMilestones = (p) => {
    let next = p;
    for (const m of MILESTONES) {
      const cur = next.milestones[m.key];
      if (cur.state !== "open") continue;
      if (!m.tasks.every((k) => next.tasks.find((t) => t.kind === k)?.state === "done")) continue;
      const critic = 7 + Math.floor(Math.random() * 3);
      const mode = next.autonomy?.[m.key] ?? m.autonomy;
      if (mode === "human") {
        next = addActivity({ ...next, milestones: { ...next.milestones, [m.key]: { ...cur, state: "awaiting", critic } } }, "director", `${m.label} sẵn sàng, chờ bạn duyệt (Critic ${critic}/10)`);
        next = { ...next, chat: [...next.chat, { who: "director", t: nowTime(), text: `${m.label} đã xong, Critic chấm ${critic}/10. Bạn xem và duyệt giúp mình để khoá mốc này.` }] };
      } else {
        next = addActivity({ ...next, milestones: { ...next.milestones, [m.key]: { state: "locked", lockedAt: nowTime(), by: "director", critic } } }, "director", `Tự duyệt và khoá ${m.label} (Critic ${critic}/10)`);
      }
    }
    return next;
  };

  const finishTask = (id, kind) => {
    if (isCancelled(id)) return;
    updateProject(id, (p) => {
      if (p.status === "cancelled") return p;
      const k = taskKind(kind);
      const t = p.tasks.find((x) => x.kind === kind);
      let next = patchTask(p, kind, { state: "done", progress: 100, cost: Number((t.cost + taskDoneCost(kind) * (t.attempts > 1 ? 0.6 : 1)).toFixed(2)) });
      if (kind === "storyboard" && next.shots.length === 0) next = { ...next, shots: makeShots(next.format.durationS, Math.floor(Math.random() * 360)) };
      if (kind === "shots")
        next = { ...next, shots: next.shots.map((s) => (s.state === "approved" ? s : { ...s, state: "approved", takes: [7, 8, 9].map((score, i) => ({ id: `t${i + 1}`, score, cost: 0.4 })), selected: 2 })) };
      next = addActivity(next, k.agent, `${k.label} xong`);
      return settleMilestones(next);
    });
    later(() => dispatch(id), 300);
  };

  // Giao mọi task đủ đầu vào
  const dispatch = (id) => {
    const p = getProject(id);
    if (!p || p.status === "cancelled") return;
    const ready = p.tasks.filter((t) => t.state === "todo" && depsMet(p, t));
    if (ready.length === 0) return;
    updateProject(id, (cur) =>
      ready.reduce(
        (acc, t) => addActivity(patchTask(acc, t.kind, { state: "running", attempts: t.attempts + 1, progress: 10 }), "director", `Đạo diễn → ${AGENTS[taskKind(t.kind).agent]}: ${taskKind(t.kind).label}`),
        cur,
      ),
    );
    ready.forEach((t, i) => later(() => finishTask(id, t.kind), 1400 + i * 500));
  };

  const approveMilestone = (id, key) => {
    updateProject(id, (p) =>
      addActivity({ ...p, milestones: { ...p.milestones, [key]: { ...p.milestones[key], state: "locked", lockedAt: nowTime(), by: "human" } } }, "director", `Bạn đã duyệt và khoá ${milestone(key).label}`),
    );
    later(() => dispatch(id), 400);
  };

  const returnMilestone = (id, key, feedback) => {
    const m = milestone(key);
    // Trả lại task cuối của mốc (thường là thứ người vừa xem)
    const kind = m.tasks[m.tasks.length - 1];
    updateProject(id, (p) => {
      const t = p.tasks.find((x) => x.kind === kind);
      let next = { ...p, milestones: { ...p.milestones, [key]: { ...p.milestones[key], state: "open" } } };
      next = patchTask(next, kind, { state: "running", attempts: t.attempts + 1, progress: 10 });
      return addActivity(next, "director", `Trả lại ${taskKind(kind).label}${feedback ? `: "${feedback}"` : ""}`);
    });
    later(() => finishTask(id, kind), 1800);
  };

  const sendMessage = (id, text) => {
    updateProject(id, (p) => ({ ...p, chat: [...p.chat, { who: "human", t: nowTime(), text }] }));
    later(() => {
      updateProject(id, (p) => {
        const lockedMs = MILESTONES.filter((m) => p.milestones[m.key].state === "locked");
        const reopens = lockedMs.length > 2 ? [lockedMs[lockedMs.length - 1].key] : [];
        const change = { id: "chg_" + Math.random().toString(16).slice(2, 6), text, state: "proposed", estUsd: Number((0.04 + Math.random() * 0.6).toFixed(2)), reopens, affects: reopens.length ? milestone(reopens[0]).tasks.map((k) => taskKind(k).label) : ["Kế hoạch"] };
        return {
          ...p,
          changes: [...p.changes, change],
          chat: [...p.chat, { who: "director", t: nowTime(), text: "Mình đã tính tác động và tạo đề xuất thay đổi bên dưới. Bạn đồng ý thì mình giao việc." }],
        };
      });
    }, 900);
  };

  const resolveChange = (id, cid, accept) =>
    updateProject(id, (p) => {
      const c = p.changes.find((x) => x.id === cid);
      let next = { ...p, changes: p.changes.map((x) => (x.id === cid ? { ...x, state: accept ? "accepted" : "rejected" } : x)) };
      return addActivity(next, "director", `${accept ? "Đồng ý" : "Bỏ"} đề xuất: "${c.text}"`);
    });

  // ---------------- Trinh sát: quét ngay ----------------
  const [scan, setScan] = useState(initial.scan ?? { running: false, lastAt: "06:00", lastAdded: 3 });
  const [scout, setScout] = useState(initial.scout ?? {
    enabled: true, frequency: "6h", time: "06:00", weekday: "T2", platforms: ["YouTube", "TikTok"],
    niches: [
      { name: "Thú cưng", keywords: "#mèo, #chó, thú cưng", enabled: true },
      { name: "Tết, lễ hội", keywords: "#tết, #giaothừa, lì xì", enabled: true },
      { name: "Ẩm thực", keywords: "#nấuăn, món ngon 5 phút", enabled: true },
      { name: "Lịch sử, khoa học", keywords: "lịch sử Việt, khoa học vui", enabled: false },
    ],
    minScore: 65, maxPerScan: 3, expireDays: 14, model: "openrouter/google/gemini-2.5-flash",
  });
  // Gộp vào snapshot (khai báo sau phần snapshot ở trên)
  snapshot.current = { ...snapshot.current, scan, scout };
  const scoutRef = useRef(scout);
  scoutRef.current = scout;
  const scanPool = useRef(0);
  const scanNow = () => {
    if (scan.running) return;
    setScan((s) => ({ ...s, running: true }));
    later(() => {
      // Lấy lần lượt từ kho mẫu, lọc theo nền tảng và điểm tối thiểu trong Cài đặt → Trinh sát
      const cfg = scoutRef.current;
      const start = scanPool.current;
      const batch = [...SCAN_POOL.slice(start), ...SCAN_POOL.slice(0, start)].slice(0, 3);
      scanPool.current = (start + 3) % SCAN_POOL.length;
      const picks = batch.filter((x) => cfg.platforms.includes(x.platform) && x.score >= cfg.minScore).slice(0, cfg.maxPerScan);
      const t = nowTime();
      const fresh = picks.map((x) => ({ ...x, id: "i" + Math.random().toString(16).slice(2, 7), status: "pending", note: "", projectId: null, foundAt: t }));
      setIdeas((is) => [...fresh, ...is]);
      setScan({ running: false, lastAt: t, lastAdded: fresh.length });
    }, 2500);
  };

  const approveIdea = (idea) => {
    const id = "prj_" + Math.random().toString(16).slice(2, 6);
    const project = {
      id, ideaId: idea.id, title: idea.title, status: "active",
      format: { ratio: "9:16", durationS: 45, platforms: [idea.platform], languages: ["Tiếng Việt"] },
      budget: { capUsd: 20 },
      brief: defaultBrief(idea.title),
      milestones: Object.fromEntries(MILESTONES.map((m) => [m.key, { state: "open", lockedAt: null, by: null, critic: null }])),
      tasks: buildTasks({}, taskDefaults),
      shots: [],
      chat: [{ who: "director", t: nowTime(), text: `Mình đã lập kế hoạch ${TASK_KINDS.length} việc cho "${idea.title}". Bắt đầu bằng creative brief.` }],
      changes: [],
      activity: [{ t: nowTime(), agent: "director", text: `Tạo project từ ý tưởng "${idea.title}"` }],
    };
    setProjects((ps) => [project, ...ps]);
    setIdeas((is) => is.map((i) => (i.id === idea.id ? { ...i, status: "approved", projectId: id } : i)));
    later(() => dispatch(id), 600);
    return id;
  };

  // ---------------- Cài đặt: provider ----------------
  const patchProvider = (pid, patch) =>
    setProviders((ps) => ps.map((p) => (p.id === pid ? { ...p, ...(typeof patch === "function" ? patch(p) : patch) } : p)));

  const testConnection = (pid) =>
    new Promise((resolve) => {
      later(() => {
        const p = providersRef.current.find((x) => x.id === pid);
        let result;
        if (!p) result = { ok: false, error: "Không tìm thấy provider" };
        else if (p.needsKey && !p.keyHint) result = { ok: false, error: "Chưa có API key" };
        else if (p.custom && !p.baseUrl) result = { ok: false, error: "Chưa có Base URL" };
        else if (p.simulateError) result = { ok: false, error: p.simulateError };
        else result = { ok: true, latency: 120 + Math.round(Math.random() * 480) };
        if (p) {
          patchProvider(pid, {
            status: result.ok ? "connected" : p.needsKey && !p.keyHint ? "missing" : "error",
            lastError: result.error ?? null,
            latency: result.latency ?? null,
            checkedAt: nowTime(),
          });
        }
        resolve(result);
      }, 900);
    });

  const value = {
    ideas,
    projects,
    providers,
    defaults,

    approveIdea,
    scan,
    scanNow,
    // Ý tưởng thêm tay: chưa có số liệu trend, chưa chấm điểm
    addIdea: ({ title, platform, tags, note }) => {
      const id = "i" + Math.random().toString(16).slice(2, 7);
      setIdeas((is) => [{ id, title, platform, source: "Thêm tay", views: "—", growth: "—", score: null, status: "pending", tags, note, projectId: null, manual: true, foundAt: nowTime() }, ...is]);
      return id;
    },
    scout,
    setScout,
    rejectIdea: (id) => setIdeas((is) => is.map((i) => (i.id === id ? { ...i, status: "rejected" } : i))),
    restoreIdea: (id) => setIdeas((is) => is.map((i) => (i.id === id ? { ...i, status: "pending" } : i))),
    approveMilestone,
    returnMilestone,
    sendMessage,
    resolveChange,
    setBrief: (id, brief) => updateProject(id, (p) => ({ ...p, brief })),
    setTaskModel: (id, kind, model) => updateProject(id, (p) => patchTask(p, kind, { model })),
    setTaskEngine: (id, kind, engine) => {
      const k = taskKind(kind);
      updateProject(id, (p) =>
        addActivity(
          patchTask(p, kind, { engine, model: defaultModel(k.stepKey, engine), tool: engine === "code" ? defaultsRef.current[k.stepKey]?.tool || DEFAULT_TOOL : null }),
          "director",
          `${k.label}: chuyển sang ${engine === "code" ? "vẽ bằng code (Remotion)" : "model AI"}`,
        ),
      );
    },
    setTaskTool: (id, kind, tool) => updateProject(id, (p) => patchTask(p, kind, { tool })),
    selectTake: (id, no, take) => updateProject(id, (p) => ({ ...p, shots: p.shots.map((s) => (s.no === no ? { ...s, selected: take } : s)) })),
    redoShot: (id, no, feedback) => {
      updateProject(id, (p) =>
        addActivity({ ...p, shots: p.shots.map((s) => (s.no === no ? { ...s, state: "generating" } : s)) }, "director", `Đạo diễn → Quay shot: làm lại shot ${no}${feedback ? ` ("${feedback}")` : ""}`),
      );
      later(
        () =>
          updateProject(id, (p) => ({
            ...p,
            shots: p.shots.map((s) => (s.no === no ? { ...s, state: "approved", takes: [...s.takes, { id: `t${s.takes.length + 1}`, score: 9, cost: 0.4 }], selected: s.takes.length } : s)),
            tasks: p.tasks.map((t) => (t.kind === "shots" ? { ...t, cost: Number((t.cost + 0.4).toFixed(2)) } : t)),
          })),
        1600,
      );
    },
    cancelProject: (id) =>
      updateProject(id, (p) =>
        addActivity(
          { ...p, status: "cancelled", tasks: p.tasks.map((t) => (t.state === "running" ? { ...t, state: "failed" } : t)) },
          "director",
          "Project đã bị huỷ",
        ),
      ),

    setProviderEnabled: (pid, enabled) => patchProvider(pid, { enabled }),
    // Bản mock chỉ giữ 4 ký tự cuối của key, không lưu và không gửi key đi đâu
    saveKey: (pid, key) =>
      patchProvider(pid, { keyHint: key.slice(-4), status: "unverified", lastError: null, latency: null, simulateError: null }),
    removeKey: (pid) => patchProvider(pid, { keyHint: "", status: "missing", lastError: null, latency: null }),
    setBaseUrl: (pid, baseUrl) => patchProvider(pid, (p) => ({ baseUrl, status: p.status === "connected" ? "unverified" : p.status })),
    setLimit: (pid, limit) => patchProvider(pid, { limit }),
    setModelEnabled: (pid, mid, enabled) =>
      patchProvider(pid, (p) => ({ models: p.models.map((x) => (x.id === mid ? { ...x, enabled } : x)) })),
    testConnection,
    addProvider: ({ name, cap, baseUrl, key, modelIds }) => {
      let id = slugify(name);
      while (providersRef.current.some((p) => p.id === id)) id += "-2";
      const provider = {
        id, name, logo: name.trim().slice(0, 2).toUpperCase(), gateway: cap === "text" ? "litellm" : "direct",
        needsKey: Boolean(key), custom: true, enabled: true, status: "unverified", keyHint: key ? key.slice(-4) : "",
        baseUrl, latency: null, checkedAt: null, lastError: null, spend: 0, limit: 0,
        models: modelIds.map((mid) => ({ id: mid.includes("/") ? mid : `${id}/${mid}`, name: mid, cap, price: "—", enabled: true })),
      };
      setProviders((ps) => [...ps, provider]);
      return id;
    },
    removeProvider: (pid) => {
      const ids = new Set(providersRef.current.find((p) => p.id === pid)?.models.map((x) => x.id) ?? []);
      setProviders((ps) => ps.filter((p) => p.id !== pid));
      setDefaults((d) =>
        Object.fromEntries(
          Object.entries(d).map(([k, v]) => [k, { model: ids.has(v.model) ? "" : v.model, fallback: ids.has(v.fallback) ? "" : v.fallback }]),
        ),
      );
    },
    // Đổi cách làm thì xoá model đã chọn vì loại model khác nhau
    setDefault: (key, field, value) =>
      setDefaults((d) => {
        const cur = d[key] ?? { engine: defaultEngine(key), model: "", fallback: "" };
        return {
          ...d,
          [key]: field === "engine" ? { engine: value, model: "", fallback: "", tool: value === "code" ? DEFAULT_TOOL : "" } : { ...cur, [field]: value },
        };
      }),

    // ---------------- Cài đặt: công cụ vẽ ----------------
    tools,
    patchTool: (tid, patch) => setTools((ts) => ts.map((t) => (t.id === tid ? { ...t, ...patch } : t))),
    testTool: (tid) =>
      new Promise((resolve) => {
        later(() => {
          const t = toolsRef.current.find((x) => x.id === tid);
          let r;
          if (!t) r = { ok: false, error: "Không tìm thấy instance" };
          else if (t.runtime === "server" && !t.endpoint) r = { ok: false, error: "Chưa có endpoint" };
          else if (t.simulateError) r = { ok: false, error: t.simulateError };
          else r = { ok: true, renderMs: t.type === "resvg" ? 120 + Math.round(Math.random() * 120) : 1500 + Math.round(Math.random() * 2000) };
          if (t) {
            setTools((ts) =>
              ts.map((x) => (x.id === tid ? { ...x, status: r.ok ? "online" : "error", lastError: r.error ?? null, renderMs: r.renderMs ?? null, checkedAt: nowTime() } : x)),
            );
          }
          resolve(r);
        }, 1100);
      }),
    addTool: (data) => {
      let id = slugify(data.name);
      while (toolsRef.current.some((t) => t.id === id)) id += "-2";
      setTools((ts) => [
        ...ts,
        { ...data, id, enabled: true, status: "unchecked", running: 0, queued: 0, renderMs: null, checkedAt: null, lastError: null },
      ]);
      return id;
    },
    removeTool: (tid) => {
      setTools((ts) => ts.filter((t) => t.id !== tid));
      setDefaults((d) => Object.fromEntries(Object.entries(d).map(([k, v]) => [k, v.tool === tid ? { ...v, tool: "" } : v])));
    },
  };

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error("useStore phải nằm trong StoreProvider");
  return ctx;
}
