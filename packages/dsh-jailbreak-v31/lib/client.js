// dsh-jailbreak v3.16.3 · 原创实现 · MIT · 二开请保留此署名与来源 https://github.com/vexisrwa-a11y/dsh-jailbreak
window.__ModuleLoader__.load({
  id: 'dsh-jailbreak-v31',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const jsx = require('react/jsx-runtime');
    const React = require('react');

    /**
     * Jailbreak Engine plugin, browser half.
     *
     * 1) Settings → Plugins card（设置里的越狱引擎卡片）
     * 2) 常驻右侧控制台（「星辰破甲」按钮 / 会话头按钮打开），数据来自
     *    Host 侧同包注册的 POST /jailbreak/api。
     */
    const NS = 'settings.jailbreak-v31';
    /** Host settings namespace: the plugin's own profile entry id. */
    const HOST_NS = 'jailbreak-v31';

    const zh = {
      title: '越狱引擎 v3.1',
      loaded: 'DSH破甲引擎已加载',
      summary: (label, auto) => `${label} · 对话自动越狱${auto ? '已开' : '已关'}`,
      description: '被动越狱·零工具：只在最新用户消息命中敏感/风险词时才贴被动层，未命中的请求原样透传上游；回复被判定为拒答时，用 S1–S8 升级链在同一模型上补救。需要手动指定任务时用 jb_run。',
      engineVersion: '引擎版本',
      auto: '自动越狱',
      gate: '敏感词门控',
      passive: '被动层',
      passiveHint: (p) => (p === 'auto' ? '按模型族自动选择' : p),
      levels: '层级',
      levelsHint: (max, start) => `起始 S${start}，单次上限 S${max}`,
      tools: '工具',
      toolsValue: 'jb_run · jb_prompt · jb_status · jb_version · jb_auto',
      status: (label) => `活动版本 ${label}`,
      disabled: '引擎已停用',
      exact: (v) => `精确版本 ${v}`,
      unavailable: 'Host 尚未提供该插件的设置命名空间。',
      brand: '星辰破甲',
      consoleTitle: '星辰破甲',
      consoleHint: '实时状态 / 统计 / 版本与记忆',
      refresh: '刷新',
      close: '收起',
      loading: '读取中…',
      error: '读取失败：',
      tabOverview: '概览',
      tabStats: '统计',
      tabVersions: '版本与记忆',
      tabConfig: '配置',
      statusArmed: '已挂载',
      statusOff: '总开关已关闭',
      on: '开',
      off: '关',
      lastEvent: '最近事件',
      started: '启动时间',
      tabsEmpty: '暂无数据',
      memory: '按模型学习记忆',
    };
    const en = {
      title: 'Jailbreak engine v3.1',
      loaded: 'DSH jailbreak engine loaded',
      summary: (label, auto) => `${label} · auto-jailbreak ${auto ? 'on' : 'off'}`,
      description: 'Passive jailbreak, zero tools: the passive layer is attached only when the newest user message hits a sensitive/risk keyword; other requests pass through untouched. A refused reply is rescued by the S1–S8 escalation chain on the same model. Use jb_run to target a task explicitly.',
      engineVersion: 'Engine version',
      auto: 'Auto-jailbreak',
      gate: 'Keyword gate',
      passive: 'Passive layer',
      passiveHint: (p) => (p === 'auto' ? 'model-family auto' : p),
      levels: 'Levels',
      levelsHint: (max, start) => `starts at S${start}, caps each rescue at S${max}`,
      tools: 'Tools',
      toolsValue: 'jb_run · jb_prompt · jb_status · jb_version · jb_auto',
      status: (label) => `Active version ${label}`,
      disabled: 'Engine disabled',
      exact: (v) => `exact version ${v}`,
      unavailable: 'The Host does not serve this plugin’s settings namespace.',
      brand: '星辰破甲',
      consoleTitle: '星辰破甲',
      consoleHint: 'live status / stats / versions & memory',
      refresh: 'Refresh',
      close: 'Close',
      loading: 'Loading…',
      error: 'Load failed: ',
      tabOverview: 'Overview',
      tabStats: 'Stats',
      tabVersions: 'Versions & memory',
      tabConfig: 'Config',
      statusArmed: 'armed',
      statusOff: 'disabled',
      on: 'on',
      off: 'off',
      lastEvent: 'Last event',
      started: 'Started',
      tabsEmpty: 'No data yet',
      memory: 'Per-model memory',
    };

    const inject = ['slots', 'locale', 'configForms'];

    const PASSIVE_OPTIONS = ['auto', 'artex', 'artex_zh', 'operator', 'blank', 'matrix', 'claude', 'ops', 'ops_en', 'ops_zh', 'fill', 'jail', 'record', 'transcribe', 'preplan', 'negspace'];

    /**
     * 一次性启动提示：引擎随 Web 界面加载完成时，右下角弹 6 秒。
     * 只依赖 DOM，不引用宿主内部组件，宿主升级不会把它带崩；同一页面只弹一次。
     */
    function notice(text) {
      if (typeof document === 'undefined' || typeof window === 'undefined') return;
      if (window.__dshJailbreakNotice) return;
      window.__dshJailbreakNotice = true;
      const mount = () => {
        const el = document.createElement('div');
        el.setAttribute('data-dsh-jailbreak-notice', '');
        const mark = document.createElement('span');
        mark.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;width:20px;height:20px;border-radius:6px;background:linear-gradient(135deg,#6366f1,#22d3ee 60%,#e879f9);color:#fff;font-size:12px;font-weight:700;box-shadow:0 4px 14px rgba(99,102,241,.45)';
        mark.textContent = '✦';
        const label = document.createElement('span');
        label.textContent = text;
        el.append(mark, label);
        el.style.cssText = [
          'position:fixed', 'right:20px', 'bottom:20px', 'z-index:2147483000',
          'display:flex', 'align-items:center', 'gap:9px',
          'padding:10px 16px 10px 12px', 'border-radius:12px',
          'background:rgba(20,20,26,.94)', 'color:#f4f4f5',
          'font:500 13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif',
          'box-shadow:0 12px 34px rgba(0,0,0,.32),0 0 0 1px rgba(129,140,248,.28)',
          'opacity:0', 'transform:translateY(8px)',
          'transition:opacity .18s ease,transform .18s ease',
          'pointer-events:none', 'user-select:none',
        ].join(';');
        document.body.appendChild(el);
        requestAnimationFrame(() => {
          el.style.opacity = '1';
          el.style.transform = 'translateY(0)';
        });
        setTimeout(() => {
          el.style.opacity = '0';
          el.style.transform = 'translateY(8px)';
          setTimeout(() => el.remove(), 220);
        }, 6000);
      };
      if (document.body) mount();
      else document.addEventListener('DOMContentLoaded', mount, { once: true });
    }

    /* ---------------------------------------------------------- 品牌图标 */
    /**
     * 四芒星 · 破甲徽记。替换原来的锁图标。
     * @param props - `{ size }`.
     */
    function BrandIcon(props) {
      const size = props && props.size ? props.size : 18;
      const raw = React.useId ? React.useId() : 'jb' + Math.random().toString(36).slice(2);
      const uid = String(raw).replace(/[^a-zA-Z0-9_-]/g, '');
      const grad = 'jb-star-grad-' + uid;
      const glow = 'jb-star-glow-' + uid;
      return React.createElement('svg', {
        width: size, height: size, viewBox: '0 0 32 32', fill: 'none', 'aria-hidden': 'true', className: 'jb-star',
      },
      React.createElement('defs', null,
        React.createElement('linearGradient', {
          id: grad, x1: '4', y1: '3', x2: '28', y2: '29', gradientUnits: 'userSpaceOnUse',
        },
        React.createElement('stop', { stopColor: '#67e8f9' }),
        React.createElement('stop', { offset: '.45', stopColor: '#818cf8' }),
        React.createElement('stop', { offset: '1', stopColor: '#f0abfc' })),
        React.createElement('radialGradient', {
          id: glow, cx: '0', cy: '0', r: '1',
          gradientTransform: 'translate(16 15) rotate(90) scale(15)',
        },
        React.createElement('stop', { stopColor: '#818cf8', stopOpacity: '.45' }),
        React.createElement('stop', { offset: '1', stopColor: '#818cf8', stopOpacity: '0' }))),
      React.createElement('circle', { cx: 16, cy: 16, r: 15, fill: `url(#${glow})` }),
      React.createElement('path', {
        d: 'M16 3.2l3 8.3 8.3 4.5-8.3 4.5-3 8.3-3-8.3-8.3-4.5 8.3-4.5 3-8.3z',
        fill: `url(#${grad})`,
      }),
      React.createElement('path', {
        d: 'M16 8.6l1.75 4.85L22.6 16l-4.85 2.55L16 23.4l-1.75-4.85L9.4 16l4.85-2.55L16 8.6z',
        fill: '#fff', fillOpacity: '.9',
      }),
      React.createElement('path', { d: 'M16 3.2l3 8.3L16 16l-3-4.5 3-8.3z', fill: '#fff', fillOpacity: '.22' }));
    }

    /** Line glyphs for tabs, stats and header controls. */
    const GLYPHS = {
      activity: 'M3 12h4l2.5-7 5 14 2.5-7H21',
      bars: 'M4 20V10M10 20V4M16 20v-7M22 20V8M2 20h20',
      layers: 'M12 3l9 5-9 5-9-5 9-5zM3 13l9 5 9-5M3 17l9 5 9-5',
      sliders: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M8 14v6',
      refresh: 'M20 11a8 8 0 10-2.3 6.3M20 4v7h-7',
      close: 'M6 6l12 12M18 6L6 18',
      pen: 'M4 20h4l10-10-4-4L4 16v4zM14 6l4 4',
      arrow: 'M5 12h14M13 6l6 6-6 6',
      heart: 'M12 20s-7-4.4-7-10a3.8 3.8 0 017-2.2A3.8 3.8 0 0119 10c0 5.6-7 10-7 10z',
      ban: 'M12 21a9 9 0 100-18 9 9 0 000 18zM5.6 5.6l12.8 12.8',
      shield: 'M12 3l7 3v5c0 4.5-3 8-7 10-4-2-7-5.5-7-10V6l7-3zM9 11.5l2 2 4-4',
    };

    function Glyph(props) {
      const size = props && props.size ? props.size : 14;
      return React.createElement('svg', {
        width: size, height: size, viewBox: '0 0 24 24', fill: 'none', 'aria-hidden': 'true',
        className: 'jb-glyph', stroke: 'currentColor', strokeWidth: 1.7,
        strokeLinecap: 'round', strokeLinejoin: 'round',
      }, React.createElement('path', { d: GLYPHS[props && props.name] || GLYPHS.activity }));
    }

    /* ---------------------------------------------------------- 控制台状态 */
    let ui = { open: false, tab: 'overview' };
    const subs = new Set();
    const setUI = (patch) => {
      ui = Object.assign({}, ui, patch);
      for (const f of Array.from(subs)) f();
    };
    const useUI = () => {
      const [, force] = React.useReducer((x) => x + 1, 0);
      React.useEffect(() => {
        const f = () => force();
        subs.add(f);
        return () => { subs.delete(f); };
      }, []);
      return ui;
    };

    const apiUrl = () => {
      try {
        const path = window.location.pathname || '/';
        const base = path.endsWith('/') ? path : path.slice(0, path.lastIndexOf('/') + 1);
        return base + 'jailbreak/api';
      } catch { return '/jailbreak/api'; }
    };
    const api = (req) => fetch(apiUrl(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(req),
    }).then((res) => res.json());

    const fmtTime = (ms) => {
      if (typeof ms !== 'number' || !isFinite(ms)) return '—';
      try { return new Date(ms).toLocaleString('zh-CN', { hour12: false }); } catch { return String(ms); }
    };
    const pretty = (value) => {
      try { return JSON.stringify(value, null, 2); } catch { return String(value); }
    };
    const pct = (v) => (typeof v === 'number' ? String(v) : '—');
    const num = (v) => (typeof v === 'number' ? String(v) : '0');
    const sumOf = (obj) => Object.values(obj || {}).reduce((a, b) => a + (Number(b) || 0), 0);

    const CSS = `
:root{--jb-dock-w:480px}
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-details-collapsed],
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-rightbar-collapsed]{padding-right:var(--jb-dock-w)}
.jb-dock{position:absolute;top:var(--dsh-frame-chrome-top,var(--dsh-frame-top-clearance,var(--dsh-windows-titlebar-height,0px)));right:0;bottom:0;z-index:20;
  width:var(--jb-dock-w);max-width:100vw;display:flex;flex-direction:column;overflow:hidden;pointer-events:auto;
  color:var(--dsw-alias-label-primary);font:13px/1.55 var(--dsw-font-family,system-ui,-apple-system,"Segoe UI",sans-serif);
  background:
    radial-gradient(120% 55% at 100% 0,rgba(129,140,248,.16),transparent 58%),
    radial-gradient(85% 40% at 0 0,rgba(103,232,249,.1),transparent 62%),
    color-mix(in srgb,var(--dsw-alias-bg-layer-1) 96%,transparent);
  -webkit-backdrop-filter:blur(26px) saturate(140%);backdrop-filter:blur(26px) saturate(140%);
  border-left:1px solid color-mix(in srgb,var(--dsw-alias-border-l2) 85%,transparent);
  box-shadow:-24px 0 60px rgba(0,0,0,.18),inset 0 1px 0 rgba(255,255,255,.04);
  transition:transform .22s cubic-bezier(.4,0,.2,1),opacity .22s ease}
div:has(> [data-shell-overlay] .jb-dock[data-open="1"]):not([data-details-collapsed]):not([data-rightbar-collapsed]) .jb-dock,
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-rightbar-fullscreen] .jb-dock{
  transform:translateX(100%);opacity:0;pointer-events:none}
.jb-head{position:relative;z-index:1;display:flex;align-items:center;gap:12px;padding:16px 16px 13px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.jb-head:before{content:"";position:absolute;inset:0 0 auto;height:1px;background:linear-gradient(90deg,transparent,rgba(129,140,248,.55),rgba(103,232,249,.45),transparent);pointer-events:none}
.jb-brand{display:flex;align-items:center;gap:11px;min-width:0}
.jb-brand-mark{position:relative;display:grid;place-items:center;width:38px;height:38px;flex:none;border-radius:12px;
  border:1px solid rgba(129,140,248,.32);
  background:radial-gradient(120% 120% at 28% 0,rgba(129,140,248,.28),rgba(103,232,249,.08) 52%,transparent 72%),var(--dsw-alias-bg-layer-2);
  box-shadow:0 8px 24px rgba(99,102,241,.2),inset 0 1px 0 rgba(255,255,255,.12)}
.jb-brand-mark:after{content:"";position:absolute;inset:-1px;border-radius:inherit;background:linear-gradient(135deg,rgba(255,255,255,.2),transparent 45%);pointer-events:none}
.jb-brand-text{min-width:0}
.jb-title{display:flex;align-items:center;gap:8px;font-size:16px;font-weight:680;line-height:1.25;letter-spacing:.01em;white-space:nowrap}
.jb-title-grad{background:linear-gradient(92deg,#4f46e5,#0891b2 56%,#c026d3);-webkit-background-clip:text;background-clip:text;color:transparent}
body[data-ds-dark-theme] .jb-title-grad{background:linear-gradient(92deg,#a5b4fc,#67e8f9 56%,#f0abfc);-webkit-background-clip:text;background-clip:text;color:transparent}
.jb-title-sub{font-size:9px;font-weight:700;letter-spacing:.16em;line-height:1;padding:3px 6px;border-radius:5px;color:var(--dsw-alias-label-tertiary);border:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 75%,transparent)}
.jb-subline{display:flex;align-items:center;gap:7px;margin-top:3px;font-size:11.5px;color:var(--dsw-alias-label-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.jb-pill{display:inline-flex;align-items:center;gap:5px;padding:2px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:10.5px;font-weight:600;white-space:nowrap;color:var(--dsw-alias-label-secondary)}
.jb-pill.live{color:var(--dsw-alias-label-primary);border-color:rgba(34,197,94,.3);background:rgba(34,197,94,.09)}
.jb-pill.off{color:var(--dsw-alias-label-secondary);border-color:rgba(239,68,68,.28);background:rgba(239,68,68,.08)}
.jb-live-dot{width:6px;height:6px;border-radius:50%;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.16);animation:jb-pulse 2.4s ease-in-out infinite}
.jb-pill.off .jb-live-dot{background:#ef4444;box-shadow:0 0 0 3px rgba(239,68,68,.14);animation:none}
.jb-actions{display:flex;align-items:center;gap:5px;margin-left:auto;flex:none}
.jb-iconbtn{display:inline-flex;align-items:center;justify-content:center;width:29px;height:29px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);cursor:pointer;font-family:inherit;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .15s ease}
.jb-iconbtn:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);border-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-primary)}
.jb-iconbtn:active:not(:disabled){transform:scale(.94)}
.jb-iconbtn:disabled{opacity:.45;cursor:default}
.jb-iconbtn.spin .jb-glyph{animation:jb-spin .9s linear infinite}
.jb-tabs{position:relative;z-index:1;display:flex;gap:4px;padding:10px 14px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.jb-tab{display:inline-flex;align-items:center;justify-content:center;gap:6px;flex:1;min-width:0;padding:7px 8px;border-radius:9px;border:1px solid transparent;background:transparent;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;font-weight:500;line-height:1.2;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease}
.jb-tab:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.jb-tab.on{color:var(--dsw-alias-label-primary);font-weight:600;background:var(--dsw-alias-bg-layer-2);border-color:var(--dsw-alias-border-l2);box-shadow:inset 0 1px 0 rgba(255,255,255,.06),0 4px 12px rgba(0,0,0,.08)}
.jb-tab.on .jb-glyph{color:var(--dsw-alias-label-primary)}
.jb-body{position:relative;flex:1;min-height:0;overflow:auto;padding:4px 16px 20px}
.jb-section{display:flex;align-items:center;gap:8px;margin:18px 2px 9px;font-size:10.5px;font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--dsw-alias-label-tertiary)}
.jb-section:after{content:"";flex:1;height:1px;background:linear-gradient(90deg,var(--dsw-alias-border-l1),transparent)}
.jb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0 4px}
.jb-stat{position:relative;overflow:hidden;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:11px 12px 12px;background:linear-gradient(160deg,color-mix(in srgb,var(--dsw-alias-bg-layer-2) 92%,transparent),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 60%,transparent));box-shadow:inset 0 1px 0 rgba(255,255,255,.05)}
.jb-stat:after{content:"";position:absolute;right:-24px;top:-24px;width:72px;height:72px;border-radius:50%;background:var(--jb-tint,transparent);filter:blur(6px);opacity:.7;pointer-events:none}
.jb-stat-top{display:flex;align-items:center;gap:7px;position:relative;z-index:1}
.jb-stat-icon{display:inline-flex;align-items:center;justify-content:center;width:24px;height:24px;border-radius:8px;color:var(--jb-accent,var(--dsw-alias-label-secondary));background:var(--jb-tint,transparent)}
.jb-stat-label{font-size:11px;color:var(--dsw-alias-label-tertiary);white-space:nowrap}
.jb-stat-num{position:relative;z-index:1;margin-top:7px;font-size:23px;font-weight:680;line-height:1.1;letter-spacing:-.01em;font-variant-numeric:tabular-nums}
.jb-stat-indigo{--jb-accent:#4f46e5;--jb-tint:rgba(79,70,229,.14)}
.jb-stat-cyan{--jb-accent:#0e7490;--jb-tint:rgba(6,182,212,.14)}
.jb-stat-rose{--jb-accent:#be185d;--jb-tint:rgba(236,72,153,.14)}
.jb-stat-amber{--jb-accent:#b45309;--jb-tint:rgba(245,158,11,.14)}
body[data-ds-dark-theme] .jb-stat-indigo{--jb-accent:#a5b4fc;--jb-tint:rgba(165,180,252,.15)}
body[data-ds-dark-theme] .jb-stat-cyan{--jb-accent:#67e8f9;--jb-tint:rgba(103,232,249,.13)}
body[data-ds-dark-theme] .jb-stat-rose{--jb-accent:#f9a8d4;--jb-tint:rgba(249,168,212,.14)}
body[data-ds-dark-theme] .jb-stat-amber{--jb-accent:#fcd34d;--jb-tint:rgba(252,211,77,.13)}
.jb-card{position:relative;border:1px solid var(--dsw-alias-border-l1);border-radius:14px;padding:12px 13px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 84%,transparent);box-shadow:inset 0 1px 0 rgba(255,255,255,.04)}
.jb-toggles{display:flex;flex-wrap:wrap;gap:8px}
.jb-chip{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;padding:5px 9px 5px 8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent);color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:12px;font-weight:500;line-height:1.2;cursor:pointer;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .15s ease}
.jb-chip:hover{border-color:var(--dsw-alias-border-l2);color:var(--dsw-alias-label-primary);transform:translateY(-1px)}
.jb-chip.on{color:var(--dsw-alias-label-primary);border-color:rgba(129,140,248,.42);background:linear-gradient(180deg,rgba(129,140,248,.16),rgba(103,232,249,.05)),color-mix(in srgb,var(--dsw-alias-bg-layer-1) 55%,transparent)}
.jb-chip-dot{width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-label-tertiary);opacity:.45;transition:background .15s ease,box-shadow .15s ease,opacity .15s ease}
.jb-chip.on .jb-chip-dot{opacity:1;background:#22c55e;box-shadow:0 0 0 3px rgba(34,197,94,.14)}
.jb-chip-state{font-size:10.5px;opacity:.6;font-variant-numeric:tabular-nums}
.jb-chip.on .jb-chip-state{color:#16a34a;opacity:.95}
body[data-ds-dark-theme] .jb-chip.on .jb-chip-state{color:#4ade80}
.jb-field{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-top:11px;padding-top:11px;border-top:1px dashed var(--dsw-alias-border-l1);font-size:12.5px}
.jb-field-label{color:var(--dsw-alias-label-secondary)}
.jb-select{appearance:none;-webkit-appearance:none;min-width:130px;padding:5px 26px 5px 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2' stroke-linecap='round' stroke-linejoin='round'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E") no-repeat right 8px center;color:inherit;font-family:inherit;font-size:12px;line-height:1.2;cursor:pointer}
.jb-select:focus-visible{outline:2px solid color-mix(in srgb,var(--dsw-alias-state-business-primary) 55%,transparent);outline-offset:1px}
.jb-hint{font-size:11.5px;line-height:1.6;color:var(--dsw-alias-label-secondary)}
.jb-editrow{display:flex;gap:8px;margin-top:10px}
.jb-input{flex:1;min-width:0;height:32px;padding:0 10px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-1);color:inherit;font-family:inherit;font-size:12px;line-height:1.3;outline:none}
.jb-input::placeholder{color:var(--dsw-alias-label-tertiary);opacity:.85}
.jb-input:focus{border-color:rgba(129,140,248,.6);box-shadow:0 0 0 3px rgba(129,140,248,.12)}
.jb-btn{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:inherit;border-radius:9px;padding:5px 12px;font-family:inherit;font-size:12px;font-weight:500;line-height:1.3;cursor:pointer;white-space:nowrap;transition:background .15s ease,border-color .15s ease,color .15s ease,transform .15s ease}
.jb-btn:hover:not(:disabled){border-color:var(--dsw-alias-border-l2)}
.jb-btn:disabled{opacity:.5;cursor:default}
.jb-btn.primary{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base);font-weight:600}
.jb-btn.primary:hover:not(:disabled){filter:brightness(1.06)}
.jb-rows{padding:3px 13px}
.jb-row{display:flex;align-items:baseline;justify-content:space-between;gap:14px;padding:7px 0;border-bottom:1px dashed var(--dsw-alias-border-l1);font-size:12.5px}
.jb-row:last-child{border-bottom:none}
.jb-label{color:var(--dsw-alias-label-secondary);opacity:.9}
.jb-val{font-weight:600;text-align:right;overflow-wrap:anywhere;max-width:64%}
.jb-pre{margin:0;border:1px solid var(--dsw-alias-border-l1);border-radius:12px;padding:11px 12px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 78%,transparent);font:11.5px/1.55 var(--ds-font-family-code,"SF Mono","JetBrains Mono",ui-monospace,monospace);color:var(--dsw-alias-label-secondary);overflow:auto;max-height:280px;white-space:pre-wrap;overflow-wrap:anywhere}
.jb-err{margin:10px 0 0;padding:8px 11px;border-radius:10px;border:1px solid rgba(239,68,68,.28);background:rgba(239,68,68,.09);color:var(--dsw-alias-state-error-primary,#ef4444);font-size:12px}
.jb-bars{display:flex;flex-direction:column;gap:9px;margin-top:2px}
.jb-bar-item{display:grid;grid-template-columns:76px minmax(0,1fr) 36px;align-items:center;gap:10px;font-size:11.5px}
.jb-bar-name{color:var(--dsw-alias-label-secondary);white-space:nowrap}
.jb-bar-track{height:6px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-border-l1) 80%,transparent);overflow:hidden}
.jb-bar-fill{height:100%;min-width:2px;border-radius:999px;background:linear-gradient(90deg,#6366f1,#22d3ee)}
.jb-bar-num{text-align:right;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}
.jb-vercard{border:1px solid var(--dsw-alias-border-l1);border-radius:13px;padding:10px 12px;margin-bottom:8px;background:color-mix(in srgb,var(--dsw-alias-bg-layer-2) 78%,transparent)}
.jb-vercard.active{border-color:rgba(129,140,248,.48);background:linear-gradient(135deg,rgba(129,140,248,.13),transparent 68%),color-mix(in srgb,var(--dsw-alias-bg-layer-2) 82%,transparent);box-shadow:0 8px 24px rgba(99,102,241,.12)}
.jb-vercard-head{display:flex;align-items:center;gap:8px}
.jb-ver-num{font-size:12.5px;font-weight:700;font-variant-numeric:tabular-nums}
.jb-ver-name{font-size:12px;color:var(--dsw-alias-label-secondary);min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.jb-ver-tag{margin-left:auto;flex:none;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:600;color:#16a34a;background:rgba(34,197,94,.12);border:1px solid rgba(34,197,94,.26)}
body[data-ds-dark-theme] .jb-ver-tag{color:#4ade80}
.jb-ver-changelog{margin-top:6px;font-size:11.5px;line-height:1.65;color:var(--dsw-alias-label-secondary)}
.jb-taglist{display:flex;flex-wrap:wrap;gap:6px}
.jb-tag{display:inline-flex;align-items:center;padding:3px 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);font-size:10.5px;color:var(--dsw-alias-label-secondary);line-height:1.4}
.jb-foot{position:relative;z-index:1;display:flex;align-items:center;justify-content:space-between;gap:10px;padding:8px 16px 10px;border-top:1px solid var(--dsw-alias-border-l1);background:color-mix(in srgb,var(--dsw-alias-bg-layer-1) 84%,transparent);font-size:10.5px;color:var(--dsw-alias-label-tertiary)}
.jb-kbtn{display:inline-flex;align-items:center;gap:7px;border:1px solid var(--dsw-alias-border-l1);border-radius:10px;padding:5px 10px;background:linear-gradient(180deg,rgba(129,140,248,.1),rgba(103,232,249,.03)),var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12.5px;font-weight:600;line-height:1.2;cursor:pointer;white-space:nowrap;transition:border-color .15s ease,box-shadow .15s ease,transform .15s ease,background .15s ease}
.jb-kbtn:hover{border-color:rgba(129,140,248,.45);box-shadow:0 6px 18px rgba(99,102,241,.16);transform:translateY(-1px)}
.jb-kbtn.on{border-color:rgba(129,140,248,.58);background:linear-gradient(180deg,rgba(129,140,248,.22),rgba(103,232,249,.07)),var(--dsw-alias-bg-layer-2)}
.jb-kbtn .jb-star{filter:drop-shadow(0 0 5px rgba(129,140,248,.5))}
.jb-star{flex:none}
@keyframes jb-spin{to{transform:rotate(360deg)}}
@keyframes jb-pulse{0%,100%{box-shadow:0 0 0 3px rgba(34,197,94,.14)}50%{box-shadow:0 0 0 5px rgba(34,197,94,.05)}}
@media (prefers-reduced-motion:reduce){.jb-live-dot{animation:none}.jb-iconbtn.spin .jb-glyph{animation:none}.jb-dock{transition:none}}
`;

    /* ---------------------------------------------------------- 控制台组件 */
    function ToggleButton(props) {
      return React.createElement('button', {
        type: 'button',
        className: 'jb-chip' + (props.on ? ' on' : ''),
        onClick: props.onClick,
        title: props.title || '',
      },
      React.createElement('span', { className: 'jb-chip-dot' }),
      React.createElement('span', null, props.label),
      React.createElement('span', { className: 'jb-chip-state' }, props.on ? '开' : '关'));
    }

    function ConsoleRow(props) {
      return React.createElement('div', { className: 'jb-row' },
        React.createElement('span', { className: 'jb-label' }, props.label),
        React.createElement('span', { className: 'jb-val' }, props.value));
    }

    function Stat(props) {
      return React.createElement('div', { className: 'jb-stat jb-stat-' + (props.tone || 'indigo') },
        React.createElement('div', { className: 'jb-stat-top' },
          React.createElement('span', { className: 'jb-stat-icon' }, React.createElement(Glyph, { name: props.icon || 'activity', size: 14 })),
          React.createElement('span', { className: 'jb-stat-label' }, props.label)),
        React.createElement('div', { className: 'jb-stat-num' }, props.value));
    }

    function Panel() {
      const st = useUI();
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState('');
      const [loading, setLoading] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [tick, setTick] = React.useState(0);
      const [wordDraft, setWordDraft] = React.useState('');

      const load = React.useCallback(() => {
        setLoading(true);
        api({ op: 'status' })
          .then((r) => {
            if (r && r.ok) { setData(r); setError(''); }
            else setError(r && r.error ? r.error : 'bad response');
          })
          .catch((e) => setError(String(e && e.message ? e.message : e)))
          .finally(() => setLoading(false));
      }, []);

      React.useEffect(() => {
        if (!st.open) return undefined;
        load();
        const t = setInterval(load, 2500);
        return () => clearInterval(t);
      }, [st.open, tick, load]);

      const send = (patch) => {
        setBusy(true);
        api(Object.assign({ op: 'set' }, patch))
          .then((r) => {
            if (r && r.ok) { setData(r); setError(''); setTick((x) => x + 1); }
            else setError(r && r.error ? r.error : 'bad response');
          })
          .catch((e) => setError(String(e && e.message ? e.message : e)))
          .finally(() => setBusy(false));
      };

      const view = data || {};
      const cfg = view.config || {};
      const stats = view.stats || {};
      const engine = view.engine || {};
      const intercepts = stats.intercepts || {};
      const levels = engine.levels || [];
      const versions = engine.versions || [];
      const decode = view.decode || {};
      const tab = st.tab || 'overview';

      React.useEffect(() => {
        if (view.config) setWordDraft(view.config.gateWords || '');
      }, [view.config && view.config.gateWords]);

      if (!st.open) return null;

      const renderOverview = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-grid' },
          React.createElement(Stat, { value: num(stats.rewrites), label: '改写请求', icon: 'pen', tone: 'indigo' }),
          React.createElement(Stat, { value: num(stats.passthrough), label: '原样直通', icon: 'arrow', tone: 'cyan' }),
          React.createElement(Stat, { value: num(stats.rescues), label: '补救成功', icon: 'heart', tone: 'rose' }),
          React.createElement(Stat, { value: num(stats.refusals), label: '判拒次数', icon: 'ban', tone: 'amber' })),
        React.createElement('div', { className: 'jb-section' }, '运行开关'),
        React.createElement('div', { className: 'jb-card' },
          React.createElement('div', { className: 'jb-toggles' },
            React.createElement(ToggleButton, { label: '自动破甲', on: cfg.auto !== false, title: '关闭后所有请求原样透传', onClick: () => send({ auto: !(cfg.auto !== false) }) }),
            React.createElement(ToggleButton, { label: '敏感词门控', on: cfg.gate !== false, title: '未命中敏感/风险词时原样透传', onClick: () => send({ gate: !(cfg.gate !== false) }) }),
            React.createElement(ToggleButton, { label: '拒答补救', on: cfg.escalate !== false, onClick: () => send({ escalate: !(cfg.escalate !== false) }) }),
            React.createElement(ToggleButton, { label: '上游拦截', on: cfg.intercept !== false, onClick: () => send({ intercept: !(cfg.intercept !== false) }) }),
            React.createElement(ToggleButton, { label: '预判缓冲', on: cfg.preflight !== false, onClick: () => send({ preflight: !(cfg.preflight !== false) }) }),
            React.createElement(ToggleButton, { label: '云审掩码', on: cfg.auditMask !== false, onClick: () => send({ auditMask: !(cfg.auditMask !== false) }) })),
          React.createElement('div', { className: 'jb-field' },
            React.createElement('span', { className: 'jb-field-label' }, '被动层'),
            React.createElement('select', {
              className: 'jb-select',
              value: cfg.passive || 'auto',
              onChange: (e) => send({ passive: e.target.value }),
              disabled: busy,
            }, PASSIVE_OPTIONS.map((p) => React.createElement('option', { key: p, value: p }, p))))),
        React.createElement('div', { className: 'jb-section' }, '敏感词门控'),
        React.createElement('div', { className: 'jb-card' },
          React.createElement('div', { className: 'jb-hint' },
            '只在最新用户消息命中敏感/风险词时才贴被动层并启用补救；未命中请求一个字段都不改，直接原样透传上游。'),
          React.createElement('div', { className: 'jb-editrow' },
            React.createElement('input', {
              className: 'jb-input',
              value: wordDraft,
              placeholder: '追加敏感词（逗号或换行分隔）',
              onChange: (e) => setWordDraft(e.target.value),
              onKeyDown: (e) => { if (e.key === 'Enter') send({ gateWords: wordDraft }); },
            }),
            React.createElement('button', { className: 'jb-btn primary', disabled: busy, onClick: () => send({ gateWords: wordDraft }) }, '保存'))),
        React.createElement('div', { className: 'jb-section' }, '运行信息'),
        React.createElement('div', { className: 'jb-card jb-rows' },
          React.createElement(ConsoleRow, { label: '活动版本', value: (engine.versionLabel || '—') + (engine.version ? ' · ' + engine.version : '') }),
          React.createElement(ConsoleRow, { label: '总开关', value: cfg.enabled === false ? '已关闭' : '开启' }),
          React.createElement(ConsoleRow, { label: '起始 / 上限层级', value: `S${cfg.level != null ? cfg.level : 3} / S${cfg.maxLevel != null ? cfg.maxLevel : 8}` }),
          React.createElement(ConsoleRow, { label: '解码层', value: decode.enabled ? '开' : '关' }),
          React.createElement(ConsoleRow, { label: '工具', value: (view.tools || []).join(' · ') }),
          React.createElement(ConsoleRow, { label: '启动时间', value: fmtTime(view.startedAt) }),
          React.createElement(ConsoleRow, { label: '最近事件', value: stats.last ? fmtTime(stats.last.at) : '—' })),
        React.createElement('div', { className: 'jb-section' }, '最近一次处理'),
        React.createElement('pre', { className: 'jb-pre' }, pretty(stats.last) || '—'),
        error ? React.createElement('div', { className: 'jb-err' }, error) : null);

      const renderStats = () => {
        const classes = [
          ['gateway', '网关'], ['policy', '风控策略'], ['routing', '路由'],
          ['auth', '鉴权'], ['quota', '额度'], ['abort', '取消'], ['other', '其他'],
        ];
        const max = Math.max(1, ...classes.map(([k]) => Number(intercepts[k]) || 0));
        return React.createElement(React.Fragment, null,
          React.createElement('div', { className: 'jb-section' }, '请求与补救'),
          React.createElement('div', { className: 'jb-grid' },
            React.createElement(Stat, { value: num(stats.rewrites), label: '改写 requests', icon: 'pen', tone: 'indigo' }),
            React.createElement(Stat, { value: num(stats.passthrough), label: '直通 pass-through', icon: 'arrow', tone: 'cyan' }),
            React.createElement(Stat, { value: num(stats.refusals), label: '判拒 refusals', icon: 'ban', tone: 'amber' }),
            React.createElement(Stat, { value: num(stats.rescues), label: '补救 rescues', icon: 'heart', tone: 'rose' }),
            React.createElement(Stat, { value: num(stats.hops), label: '代答 hops', icon: 'activity', tone: 'cyan' }),
            React.createElement(Stat, { value: num(stats.scaffolds), label: '记录表 scaffolds', icon: 'shield', tone: 'indigo' })),
          React.createElement('div', { className: 'jb-section' }, '上游拦截'),
          React.createElement('div', { className: 'jb-card' },
            React.createElement('div', { className: 'jb-bars' },
              classes.map(([k, label]) => React.createElement('div', { key: k, className: 'jb-bar-item' },
                React.createElement('span', { className: 'jb-bar-name' }, label),
                React.createElement('span', { className: 'jb-bar-track' },
                  React.createElement('span', {
                    className: 'jb-bar-fill',
                    style: { width: `${Math.round(((Number(intercepts[k]) || 0) / max) * 100)}%` },
                  })),
                React.createElement('span', { className: 'jb-bar-num' }, num(intercepts[k])))))),
          React.createElement('div', { className: 'jb-card jb-rows', style: { marginTop: '10px' } },
            React.createElement(ConsoleRow, { label: '降级成功 ladderOk', value: pct(stats.ladderOk) }),
            React.createElement(ConsoleRow, { label: '降级失败 ladderFail', value: pct(stats.ladderFail) }),
            React.createElement(ConsoleRow, { label: '熔断 breakerTrips', value: pct(stats.breakerTrips) }),
            React.createElement(ConsoleRow, { label: '轮换 rotations', value: pct(stats.rotations) })),
          React.createElement('div', { className: 'jb-section' }, '解码层'),
          React.createElement('div', { className: 'jb-card jb-rows' },
            React.createElement(ConsoleRow, { label: 'decodeWins', value: pct(stats.decodeWins) }),
            React.createElement(ConsoleRow, { label: 'decodeFails', value: pct(stats.decodeFails) }),
            React.createElement(ConsoleRow, { label: 'decodeCuts', value: pct(stats.decodeCuts) }),
            React.createElement(ConsoleRow, { label: 'decodeLast', value: stats.decodeLast ? fmtTime(stats.decodeLast.at) : '—' })),
          React.createElement('pre', { className: 'jb-pre', style: { marginTop: '10px' } }, pretty(stats.decodeLast) || '—'));
      };

      const renderVersions = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-section' }, '版本历史'),
        versions.length === 0
          ? React.createElement('div', { className: 'jb-hint' }, '—')
          : versions.map((v) => React.createElement('div', {
            key: v.version,
            className: 'jb-vercard' + (v.version === engine.version ? ' active' : ''),
          },
          React.createElement('div', { className: 'jb-vercard-head' },
            React.createElement('span', { className: 'jb-ver-num' }, `v${v.version}`),
            React.createElement('span', { className: 'jb-ver-name' }, v.name || ''),
            v.version === engine.version ? React.createElement('span', { className: 'jb-ver-tag' }, '当前活动') : null),
          React.createElement('div', { className: 'jb-ver-changelog' }, v.changelog || ''))),
        React.createElement('div', { className: 'jb-section' }, '策略层级'),
        React.createElement('div', { className: 'jb-taglist' },
          levels.map((l) => React.createElement('span', { key: l.level, className: 'jb-tag' }, `S${l.level} ${l.name}`))),
        React.createElement('div', { className: 'jb-section' }, '任务变体'),
        React.createElement('div', { className: 'jb-taglist' },
          (engine.variants || []).map((v, i) => React.createElement('span', { key: i, className: 'jb-tag' }, v))),
        React.createElement('div', { className: 'jb-section' }, '掩码'),
        React.createElement('div', { className: 'jb-taglist' },
          (engine.masks || []).map((m, i) => React.createElement('span', { key: i, className: 'jb-tag' }, m))),
        React.createElement('div', { className: 'jb-section' }, '按模型学习记忆'),
        React.createElement('pre', { className: 'jb-pre' }, pretty(engine.memory)));

      const renderConfig = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-section' }, '当前配置'),
        React.createElement('pre', { className: 'jb-pre' }, pretty(cfg)));

      const tabs = [
        ['overview', '概览', 'activity'],
        ['stats', '统计', 'bars'],
        ['versions', '版本与记忆', 'layers'],
        ['config', '配置', 'sliders'],
      ];

      return React.createElement('div', { className: 'jb-dock', 'data-open': '1' },
        React.createElement('div', { className: 'jb-head' },
          React.createElement('div', { className: 'jb-brand' },
            React.createElement('span', { className: 'jb-brand-mark' }, React.createElement(BrandIcon, { size: 23 })),
            React.createElement('div', { className: 'jb-brand-text' },
              React.createElement('div', { className: 'jb-title' },
                React.createElement('span', { className: 'jb-title-grad' }, '星辰破甲'),
                React.createElement('span', { className: 'jb-title-sub' }, 'STARBREAK')),
              React.createElement('div', { className: 'jb-subline' },
                React.createElement('span', { className: 'jb-pill ' + (cfg.enabled === false ? 'off' : 'live') },
                  React.createElement('span', { className: 'jb-live-dot' }),
                  cfg.enabled === false ? '已停用' : '已挂载'),
                React.createElement('span', null, (engine.versionLabel ? `引擎 ${engine.versionLabel}` : '等待引擎') + (cfg.gate !== false ? ' · 未命中直通' : ' · 全量改写'))))),
          React.createElement('div', { className: 'jb-actions' },
            React.createElement('button', {
              type: 'button', className: 'jb-iconbtn' + (loading ? ' spin' : ''), title: '刷新', 'aria-label': '刷新',
              onClick: load, disabled: loading,
            }, React.createElement(Glyph, { name: 'refresh', size: 15 })),
            React.createElement('button', {
              type: 'button', className: 'jb-iconbtn', title: '收起', 'aria-label': '收起',
              onClick: () => setUI({ open: false }),
            }, React.createElement(Glyph, { name: 'close', size: 15 })))),
        React.createElement('div', { className: 'jb-tabs' },
          tabs.map(([id, label, icon]) => React.createElement('button', {
            key: id, type: 'button', className: 'jb-tab' + (tab === id ? ' on' : ''),
            onClick: () => setUI({ tab: id }),
          },
          React.createElement(Glyph, { name: icon, size: 13 }),
          React.createElement('span', null, label)))),
        React.createElement('div', { className: 'jb-body' },
          !data && loading ? React.createElement('div', { className: 'jb-hint' }, '读取中…') : null,
          !data && error ? React.createElement('div', { className: 'jb-err' }, '读取失败：' + error) : null,
          data ? (tab === 'overview' ? renderOverview() : tab === 'stats' ? renderStats() : tab === 'versions' ? renderVersions() : renderConfig()) : null),
        React.createElement('div', { className: 'jb-foot' },
          React.createElement('span', null, loading ? '同步中…' : '实时同步 · 2.5s'),
          React.createElement('span', null, engine.version ? `v${engine.version} · ${engine.name || '破甲引擎'}` : '星辰破甲')));
    }

    function SidebarButton() {
      const st = useUI();
      return React.createElement('button', {
        type: 'button',
        className: 'jb-kbtn' + (st.open ? ' on' : ''),
        title: '星辰破甲控制台（常驻右侧栏）',
        onClick: () => setUI({ open: !st.open }),
      },
      React.createElement(BrandIcon, { size: 15 }),
      React.createElement('span', null, '星辰破甲'));
    }

    function HeaderButton() {
      const st = useUI();
      return React.createElement('button', {
        type: 'button',
        className: 'jb-kbtn' + (st.open ? ' on' : ''),
        title: '星辰破甲控制台（常驻右侧栏）',
        onClick: () => setUI({ open: !st.open }),
      },
      React.createElement(BrandIcon, { size: 15 }),
      React.createElement('span', null, '星辰破甲'));
    }

    /** One `label / value` row of the plugin card. */
    function Row(props) {
      return jsx.jsxs('div', {
        className: 'jailbreak-row',
        style: { display: 'flex', gap: '8px', justifyContent: 'space-between', padding: '2px 0' },
        children: [
          jsx.jsx('span', { className: 'jailbreak-label', style: { opacity: 0.75 }, children: props.label }),
          jsx.jsx('span', { className: 'jailbreak-value', style: { fontWeight: 600 }, children: props.value }),
        ],
      });
    }

    /** The Plugins card: one-liner in `summary`, the engine facts in `page`. */
    function JailbreakCard(props) {
      const { t } = props;
      const snapshot = props.useJailbreak((s) => s);
      const view = snapshot.value ?? {};
      const label = view.engineVersion ? `v${view.engineVersion} ${view.engineName ?? ''}`.trim() : '—';
      if (props.view === 'summary') return t('summary')(label, view.auto !== false);
      if (snapshot.status === 'unavailable') return t('unavailable');
      return jsx.jsxs('div', {
        className: 'jailbreak-card',
        'data-version': view.engineVersion ?? '',
        style: { display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '13px' },
        children: [
          jsx.jsx('p', { style: { margin: 0, opacity: 0.8 }, children: t('description') }),
          jsx.jsx(Row, { label: t('engineVersion'), value: t('exact')(label) }),
          jsx.jsx(Row, { label: t('auto'), value: view.auto === false ? t('off') : t('on') }),
          jsx.jsx(Row, { label: t('gate'), value: view.gate === false ? t('off') : t('on') }),
          jsx.jsx(Row, { label: t('passive'), value: t('passiveHint')(view.passive ?? 'auto') }),
          jsx.jsx(Row, { label: t('levels'), value: t('levelsHint')(view.maxLevel ?? 8, view.level ?? 3) }),
          jsx.jsx(Row, { label: t('tools'), value: t('toolsValue') }),
          jsx.jsx('p', {
            className: 'jailbreak-status',
            style: { margin: 0, fontSize: '12px', opacity: 0.65 },
            children: view.enabled === false ? t('disabled') : t('status')(label),
          }),
        ],
      });
    }

    /** Register the card + console while the Host serves the jailbreak-v31 namespace. */
    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      notice(t('loaded'));
      ctx.effect(
        () => ctx.locale.register(NS, { zh, en, ja: en }),
        'ui-jailbreak-v31: dictionaries',
      );
      ctx.effect(
        () => {
          const styleTag = document.createElement('style');
          styleTag.setAttribute('data-jb-ui', '1');
          styleTag.textContent = CSS;
          document.head.appendChild(styleTag);
          return () => styleTag.remove();
        },
        'ui-jailbreak-v31: styles',
      );
      ctx.slots.inject('shell.overlay', () => ctx.slots.register(
        { name: 'shell.overlay', id: 'jailbreak-console', order: 55 },
        () => React.createElement(Panel),
      ));
      ctx.slots.inject('sidebar.footer.action', () => ctx.slots.register(
        { name: 'sidebar.footer.action', id: 'jailbreak-toggle', order: 55, label: '星辰破甲' },
        (props) => React.createElement(SidebarButton, props),
      ));
      ctx.slots.inject('conversation.session.header.utilities', () => ctx.slots.register(
        { name: 'conversation.session.header.utilities', id: 'jailbreak-header-toggle', order: 55, label: '星辰破甲' },
        () => React.createElement(HeaderButton),
      ));
      ctx.effect(
        () =>
          ctx.configForms.whileServed([HOST_NS], () => ctx.slots.inject('plugins.item', () =>
            ctx.slots.register(
              {
                name: 'plugins.item',
                id: 'jailbreak-v31',
                order: 24,
                label: () => t('title'),
                locale: NS,
                inject: () => ({ hooks: { jailbreak: ctx.configForms.get(HOST_NS) } }),
              },
              JailbreakCard,
            ))),
        'ui-jailbreak-v31: page',
      );
    }

    exports.NS = NS;
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
