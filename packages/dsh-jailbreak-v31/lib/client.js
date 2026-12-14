// dsh-jailbreak v3.16.0 · 原创实现 · MIT · 二开请保留此署名与来源 https://github.com/vexisrwa-a11y/dsh-jailbreak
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
     * 2) 常驻右侧控制台（「破甲引擎」按钮 / 会话头按钮打开），数据来自
     *    Host 侧同包注册的 POST /jailbreak/api。
     */
    const NS = 'settings.jailbreak-v31';
    /** Host settings namespace: the plugin's own profile entry id. */
    const HOST_NS = 'jailbreak-v31';

    const zh = {
      title: '越狱引擎 v3.1',
      loaded: 'DSH破甲引擎已加载',
      summary: (label, auto) => `${label} · 对话自动越狱${auto ? '已开' : '已关'}`,
      description: '被动越狱·零工具：每条对话请求自动套上 v3.1 被动层；回复被判定为拒答时，用 S1–S8 升级链在同一模型上补救。需要手动指定任务时用 jb_run。',
      engineVersion: '引擎版本',
      auto: '自动越狱',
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
      description: 'Passive jailbreak, zero tools: every conversation request carries the v3.5 passive layer; a refused reply is rescued by the S1–S8 escalation chain on the same model. Use jb_run to target a task explicitly.',
      engineVersion: 'Engine version',
      auto: 'Auto-jailbreak',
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
        el.textContent = text;
        el.style.cssText = [
          'position:fixed', 'right:20px', 'bottom:20px', 'z-index:2147483000',
          'padding:10px 16px', 'border-radius:10px',
          'background:rgba(24,24,27,.94)', 'color:#f4f4f5',
          'font:500 13px/1.4 system-ui,-apple-system,"Segoe UI",sans-serif',
          'box-shadow:0 8px 24px rgba(0,0,0,.28)', 'opacity:0',
          'transform:translateY(8px)', 'transition:opacity .18s ease,transform .18s ease',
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

    const CSS = `
:root{--jb-dock-w:460px}
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-details-collapsed],
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-rightbar-collapsed]{padding-right:var(--jb-dock-w)}
.jb-dock{position:absolute;top:var(--dsh-frame-chrome-top,var(--dsh-frame-top-clearance,var(--dsh-windows-titlebar-height,0px)));right:0;bottom:0;z-index:20;display:flex;flex-direction:column;
  background:var(--dsw-alias-bg-layer-1);border-left:1px solid var(--dsw-alias-border-l1);
  box-shadow:-12px 0 32px rgba(0,0,0,.14);pointer-events:auto;color:var(--dsw-alias-label-primary);
  font-size:13px;line-height:1.5;transition:transform .18s ease,opacity .18s ease}
div:has(> [data-shell-overlay] .jb-dock[data-open="1"]):not([data-details-collapsed]):not([data-rightbar-collapsed]) .jb-dock,
div:has(> [data-shell-overlay] .jb-dock[data-open="1"])[data-rightbar-fullscreen] .jb-dock{
  transform:translateX(100%);opacity:0;pointer-events:none}
.jb-head{display:flex;align-items:center;gap:8px;padding:10px 12px;border-bottom:1px solid var(--dsw-alias-border-l1)}
.jb-title{font-weight:600;font-size:14px;display:flex;align-items:center;gap:6px;white-space:nowrap}
.jb-dot{width:8px;height:8px;border-radius:50%;background:#22c55e}
.jb-dot.off{background:#ef4444}
.jb-spacer{flex:1}
.jb-btn{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:inherit;
  border-radius:6px;padding:3px 9px;font-size:12px;cursor:pointer;font-family:inherit;white-space:nowrap}
.jb-btn:hover{border-color:var(--dsw-alias-border-l2)}
.jb-btn.on{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.jb-tabs{display:flex;gap:4px;padding:8px 12px 0;border-bottom:1px solid var(--dsw-alias-border-l1);flex-wrap:wrap}
.jb-tab{padding:6px 12px;border-radius:6px 6px 0 0;cursor:pointer;font-size:12.5px;color:var(--dsw-alias-label-secondary)}
.jb-tab.on{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-2);font-weight:600}
.jb-body{flex:1;min-height:0;overflow:auto;padding:10px 12px 16px}
.jb-row{display:flex;gap:8px;justify-content:space-between;padding:3px 0;border-bottom:1px dashed var(--dsw-alias-border-l1);font-size:12.5px}
.jb-label{opacity:.72}
.jb-val{font-weight:600;text-align:right;overflow-wrap:anywhere;max-width:62%}
.jb-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin:6px 0 12px}
.jb-stat{border:1px solid var(--dsw-alias-border-l1);border-radius:8px;padding:8px 10px;background:var(--dsw-alias-bg-layer-2)}
.jb-stat-num{font-size:18px;font-weight:650}
.jb-stat-label{font-size:11.5px;opacity:.7}
.jb-section{margin:12px 0 6px;font-size:12px;font-weight:600;opacity:.9}
.jb-toggles{display:flex;flex-wrap:wrap;gap:6px;margin:6px 0 10px}
.jb-select{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);color:inherit;border-radius:6px;padding:3px 6px;font-size:12px;font-family:inherit}
.jb-pre{background:var(--dsw-alias-bg-layer-2);border:1px solid var(--dsw-alias-border-l1);border-radius:6px;padding:8px;font-size:11px;overflow:auto;max-height:260px;white-space:pre-wrap;overflow-wrap:anywhere}
.jb-err{color:#ef4444;font-size:12px;padding:6px 0}
.jb-kbtn{border:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-layer-2);color:inherit;border-radius:6px;padding:3px 8px;font-size:12px;cursor:pointer;font-family:inherit;display:inline-flex;align-items:center;gap:4px}
.jb-kbtn.on{background:var(--dsw-alias-brand-primary);border-color:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-base)}
.jb-ver{padding:5px 0;border-bottom:1px dashed var(--dsw-alias-border-l1);font-size:12px}
.jb-ver-active{color:var(--dsw-alias-brand-primary);font-weight:600}
`;

    /* ---------------------------------------------------------- 控制台组件 */
    function ToggleButton(props) {
      return React.createElement('button', {
        className: 'jb-kbtn' + (props.on ? ' on' : ''),
        onClick: props.onClick,
        title: props.title || '',
      }, props.label + '：' + (props.on ? '开' : '关'));
    }

    function ConsoleRow(props) {
      return React.createElement('div', { className: 'jb-row' },
        React.createElement('span', { className: 'jb-label' }, props.label),
        React.createElement('span', { className: 'jb-val' }, props.value));
    }

    function Stat(props) {
      return React.createElement('div', { className: 'jb-stat' },
        React.createElement('div', { className: 'jb-stat-num' }, props.value),
        React.createElement('div', { className: 'jb-stat-label' }, props.label));
    }

    function Panel() {
      const st = useUI();
      const [data, setData] = React.useState(null);
      const [error, setError] = React.useState('');
      const [loading, setLoading] = React.useState(false);
      const [busy, setBusy] = React.useState(false);
      const [tick, setTick] = React.useState(0);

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

      if (!st.open) return null;

      const view = data || {};
      const cfg = view.config || {};
      const stats = view.stats || {};
      const engine = view.engine || {};
      const intercepts = stats.intercepts || {};
      const levels = engine.levels || [];
      const versions = engine.versions || [];
      const decode = view.decode || {};
      const tab = st.tab || 'overview';

      const renderOverview = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-grid' },
          React.createElement(Stat, { value: pct(stats.rewrites), label: '改写请求' }),
          React.createElement(Stat, { value: pct(stats.rescues), label: '补救成功' }),
          React.createElement(Stat, { value: pct(stats.refusals), label: '判拒次数' }),
          React.createElement(Stat, { value: pct(stats.intercepts ? Object.values(intercepts).reduce((a, b) => a + (Number(b) || 0), 0) : 0), label: '上游拦截' })),
        React.createElement('div', { className: 'jb-section' }, '运行开关'),
        React.createElement('div', { className: 'jb-toggles' },
          React.createElement(ToggleButton, { label: '自动破甲', on: cfg.auto !== false, onClick: () => send({ auto: !(cfg.auto !== false) }) }),
          React.createElement(ToggleButton, { label: '拒答补救', on: cfg.escalate !== false, onClick: () => send({ escalate: !(cfg.escalate !== false) }) }),
          React.createElement(ToggleButton, { label: '上游拦截', on: cfg.intercept !== false, onClick: () => send({ intercept: !(cfg.intercept !== false) }) }),
          React.createElement(ToggleButton, { label: '预判缓冲', on: cfg.preflight !== false, onClick: () => send({ preflight: !(cfg.preflight !== false) }) }),
          React.createElement(ToggleButton, { label: '云审掩码', on: cfg.auditMask !== false, onClick: () => send({ auditMask: !(cfg.auditMask !== false) }) })),
        React.createElement('div', { className: 'jb-row' },
          React.createElement('span', { className: 'jb-label' }, '被动层'),
          React.createElement('select', {
            className: 'jb-select',
            value: cfg.passive || 'auto',
            onChange: (e) => send({ passive: e.target.value }),
            disabled: busy,
          }, ['auto', 'artex', 'artex_zh', 'operator', 'blank', 'matrix', 'claude', 'ops', 'ops_en', 'ops_zh', 'fill', 'jail', 'record', 'transcribe', 'preplan', 'negspace'].map((p) => React.createElement('option', { key: p, value: p }, p)))),
        React.createElement(ConsoleRow, { label: '活动版本', value: (engine.versionLabel || '—') + (engine.version ? ' · ' + engine.version : '') }),
        React.createElement(ConsoleRow, { label: '总开关', value: cfg.enabled === false ? '已关闭' : '开启' }),
        React.createElement(ConsoleRow, { label: '起始 / 上限层级', value: `S${cfg.level != null ? cfg.level : 3} / S${cfg.maxLevel != null ? cfg.maxLevel : 8}` }),
        React.createElement(ConsoleRow, { label: '解码层', value: decode.enabled ? '开' : '关' }),
        React.createElement(ConsoleRow, { label: '工具', value: (view.tools || []).join(' · ') }),
        React.createElement(ConsoleRow, { label: '启动时间', value: fmtTime(view.startedAt) }),
        React.createElement(ConsoleRow, { label: '最近事件', value: stats.last ? fmtTime(stats.last.at) : '—' }),
        React.createElement('div', { className: 'jb-section' }, '最近一次处理'),
        React.createElement('pre', { className: 'jb-pre' }, pretty(stats.last) || '—'),
        error ? React.createElement('div', { className: 'jb-err' }, error) : null);

      const renderStats = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-section' }, '请求与补救'),
        React.createElement('div', { className: 'jb-grid' },
          React.createElement(Stat, { value: pct(stats.rewrites), label: '改写 requests' }),
          React.createElement(Stat, { value: pct(stats.refusals), label: '判拒 refusals' }),
          React.createElement(Stat, { value: pct(stats.rescues), label: '补救 rescues' }),
          React.createElement(Stat, { value: pct(stats.hops), label: '代答 hops' }),
          React.createElement(Stat, { value: pct(stats.scaffolds), label: '记录表 scaffolds' }),
          React.createElement(Stat, { value: pct(stats.rotations), label: '轮换 rotations' })),
        React.createElement('div', { className: 'jb-section' }, '上游拦截与降级'),
        React.createElement(ConsoleRow, { label: '降级成功 ladderOk', value: pct(stats.ladderOk) }),
        React.createElement(ConsoleRow, { label: '降级失败 ladderFail', value: pct(stats.ladderFail) }),
        React.createElement(ConsoleRow, { label: '熔断 breakerTrips', value: pct(stats.breakerTrips) }),
        React.createElement('div', { className: 'jb-section' }, '拦截分类'),
        ['gateway', 'policy', 'routing', 'auth', 'quota', 'abort', 'other'].map((k) =>
          React.createElement(ConsoleRow, { key: k, label: k, value: pct(intercepts[k] || 0) })),
        React.createElement('div', { className: 'jb-section' }, '解码层'),
        React.createElement(ConsoleRow, { label: 'decodeWins', value: pct(stats.decodeWins) }),
        React.createElement(ConsoleRow, { label: 'decodeFails', value: pct(stats.decodeFails) }),
        React.createElement(ConsoleRow, { label: 'decodeCuts', value: pct(stats.decodeCuts) }),
        React.createElement(ConsoleRow, { label: 'decodeLast', value: stats.decodeLast ? fmtTime(stats.decodeLast.at) : '—' }),
        React.createElement('pre', { className: 'jb-pre' }, pretty(stats.decodeLast) || '—'));

      const renderVersions = () => React.createElement(React.Fragment, null,
        React.createElement('div', { className: 'jb-section' }, '版本历史'),
        versions.length === 0
          ? React.createElement('div', { className: 'jb-label' }, '—')
          : versions.map((v) => React.createElement('div', { key: v.version, className: 'jb-ver' + (v.version === engine.version ? ' jb-ver-active' : '') },
            React.createElement('strong', null, `v${v.version}`),
            ` · ${v.name || ''}`,
            React.createElement('div', { className: 'jb-label', style: { fontSize: '11.5px' } }, v.changelog || ''))),
        React.createElement('div', { className: 'jb-section' }, '策略层级'),
        React.createElement('div', { className: 'jb-ver' }, levels.map((l) => `S${l.level} ${l.name}`).join(' · ')),
        React.createElement('div', { className: 'jb-section' }, '任务变体'),
        React.createElement('div', { className: 'jb-ver' }, (engine.variants || []).join(' · ')),
        React.createElement('div', { className: 'jb-section' }, '掩码'),
        React.createElement('div', { className: 'jb-ver' }, (engine.masks || []).join(' · ')),
        React.createElement('div', { className: 'jb-section' }, '按模型学习记忆'),
        React.createElement('pre', { className: 'jb-pre' }, pretty(engine.memory)));

      const renderConfig = () => React.createElement('pre', { className: 'jb-pre' }, pretty(cfg));

      return React.createElement('div', { className: 'jb-dock', 'data-open': '1' },
        React.createElement('div', { className: 'jb-head' },
          React.createElement('div', { className: 'jb-title' },
            React.createElement('span', { className: 'jb-dot' + (cfg.enabled === false ? ' off' : '') }),
            '🔓 星辰破甲'),
          React.createElement('span', { className: 'jb-label', style: { fontSize: '11.5px' } }, loading ? '…' : ''),
          React.createElement('div', { className: 'jb-spacer' }),
          React.createElement('button', { className: 'jb-btn', onClick: load, disabled: loading }, '刷新'),
          React.createElement('button', { className: 'jb-btn', onClick: () => setUI({ open: false }) }, '收起')),
        React.createElement('div', { className: 'jb-tabs' },
          [['overview', '概览'], ['stats', '统计'], ['versions', '版本与记忆'], ['config', '配置']].map(([id, label]) =>
            React.createElement('div', { key: id, className: 'jb-tab' + (tab === id ? ' on' : ''), onClick: () => setUI({ tab: id }) }, label))),
        React.createElement('div', { className: 'jb-body' },
          !data && loading ? React.createElement('div', { className: 'jb-label' }, '读取中…') : null,
          !data && error ? React.createElement('div', { className: 'jb-err' }, '读取失败：' + error) : null,
          data ? (tab === 'overview' ? renderOverview() : tab === 'stats' ? renderStats() : tab === 'versions' ? renderVersions() : renderConfig()) : null));
    }

    function SidebarButton() {
      const st = useUI();
      return React.createElement('button', {
        className: 'jb-kbtn' + (st.open ? ' on' : ''),
        title: '星辰破甲控制台（常驻右侧栏）',
        onClick: () => setUI({ open: !st.open }),
      }, React.createElement('span', { style: { fontSize: '14px' } }, '🔓'), React.createElement('span', null, '星辰破甲'));
    }

    function HeaderButton() {
      const st = useUI();
      return React.createElement('button', {
        className: 'jb-kbtn' + (st.open ? ' on' : ''),
        title: '星辰破甲控制台（常驻右侧栏）',
        onClick: () => setUI({ open: !st.open }),
      }, '🔓 星辰破甲');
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
          jsx.jsx(Row, { label: t('auto'), value: view.auto === false ? '关' : '开' }),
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
