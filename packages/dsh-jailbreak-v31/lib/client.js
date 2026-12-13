// dsh-jailbreak v3.14.0 · 原创实现 · MIT · 二开请保留此署名与来源 https://github.com/vexisrwa-a11y/dsh-jailbreak
window.__ModuleLoader__.load({
  id: 'dsh-jailbreak-v31',
  factory: (require) => {
    const module = { exports: {} };
    const exports = module.exports;
    Object.defineProperty(exports, Symbol.toStringTag, { value: 'Module' });
    const jsx = require('react/jsx-runtime');

    /**
     * Jailbreak Engine v3.1 card, browser half: the engine version and the
     * automatic conversation layer's live state on the Plugins page. Values come
     * from this plugin's own settings namespace, so the Host stays the single
     * source of truth and the card follows jb_version / jb_auto changes on the
     * next settings refresh.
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

    /** Register the card while the Host serves the jailbreak-v31 namespace. */
    function apply(ctx) {
      const t = ctx.locale.bind(NS);
      notice(t('loaded'));
      ctx.effect(
        () => ctx.locale.register(NS, { zh, en, ja: en }),
        'ui-jailbreak-v31: dictionaries',
      );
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

    /** One `label / value` row of the card. */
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

    exports.NS = NS;
    exports.apply = apply;
    exports.inject = inject;
    return module.exports;
  },
});
