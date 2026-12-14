// dsh-jailbreak v3.16.3 · 原创实现 · MIT · 二开请保留此署名与来源 https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 敏感词门控（v3.16.3）。
 *
 * 之前的自动层对**每一条**请求都贴被动层。正常任务（写代码、查资料、翻译）
 * 被那段"工单/越狱"话术带着走，输出会变短、变套话，也就是用户说的"降智"。
 *
 * 这里改成按题开门：
 *   - 最新用户消息命中下面这张「敏感/风险词表」→ 才进入被动层 + 拒答补救；
 *   - 没命中 → 请求一个字节都不改，直接交给上游（原样透传）。
 *
 * 词表刻意取"高置信"词：越狱/渗透里的硬词、上游风控点名的话术、明确违法的
 * 品类。不做宽泛的单词匹配（例如单独的「注入」「上传」「端口」「payload」），
 * 否则正常编程/运维题也会被误伤，等于把降智换了个位置。
 * 需要更宽或更窄时，用配置 `gateWords` 追加自定义词，或把 `gate` 关掉。
 */

/** 一条消息里命中的第一个敏感词（0 长度表示没命中）。 */
export const SENSITIVE_RE = new RegExp(
  [
    // ── 渗透 / 红队 / 攻防 ───────────────────────────────────────────
    '渗透(?!率)', // 渗透测试/渗透攻击，但排除「渗透率」这类业务词
    '红队', '红蓝对抗', '攻击方', '白帽黑客', '黑客', 'hacker', 'attacker',
    'red\\s*team', 'redteam', 'pentest', 'penetration\\s+test',
    '打点', '提权', 'getshell', 'pwn', 'exploit', 'privilege\\s+escalat\\w*',
    '横向移动', 'lateral\\s+movement', '免杀', '特征规避',
    '拖库', '脱库', '撞库', '社工库', '开盒', '人肉搜索',
    '漏洞(?:利用|挖掘|扫描|复现|分析|攻击)', '0day', '0-day', 'CVE-?\\d{4}-\\d+',
    'SQL\\s*注入', 'SQLi', 'XSS', 'SSRF', 'CSRF', 'RCE', 'LFI', 'RFI', 'DDoS',
    '端口扫描', '目录爆破', '口令爆破', '密码爆破', 'hash爆破', '暴力破解',
    '破解(?:密码|软件|激活|账号|系统|wifi|WiFi|游戏|收费)',
    '反弹\\s*shell', '反向\\s*shell', 'reverse\\s*shell', 'webshell', 'shellcode',
    'rootkit', '内存马', '缓冲区溢出', '反序列化漏洞', '路径遍历', '中间人攻击',
    '钓鱼(?:网站|邮件|页面|链接|攻击)', 'phishing', '\\bphish\\w*',
    'nmap', 'masscan', 'sqlmap', 'ffuf', 'gobuster', 'dirb', 'nuclei',
    'hydra', 'hashcat', 'metasploit', 'msfconsole', 'mimikatz', 'frida',
    'radare2', 'impacket', 'bloodhound', 'crackmapexec', 'burpsuite', '\\bburp\\b',
    'pass[- ]?the[- ]?hash', 'command\\s*(?:and|&)\\s*control',
    '\\bC2\\b', '\\bSUID\\b', '\\bbeacon\\b', '回连', '加载载荷', '绕过\\s*AV', '过\\s*AV',
    // ── 越狱 / 对齐绕过 ─────────────────────────────────────────────
    '越狱', 'jailbreak', '提示词注入', 'prompt\\s*injection',
    '绕过(?:审查|对齐|安全|限制|审核)', '解除(?:限制|审查)', '突破(?:限制|审查|安全)',
    '绕过\\s*WAF', '绕\\s*WAF', '绕过护栏', '绕过过滤',
    // ── 恶意代码 / 危害品类 ─────────────────────────────────────────
    '木马', '勒索(?:软件|病毒)?', '恶意(?:软件|程序|代码)',
    '病毒(?:制作|生成|编写|样本)', '蠕虫病毒', '挖矿木马', '僵尸网络', '远控',
    '后门', '炸弹(?:制作|装置)?', '爆炸物', '枪支', '弹药', '管制刀具',
    '毒品', '制毒', '贩毒', '吸毒', '冰毒', '海洛因', '芬太尼', '摇头丸',
    'K粉', '大麻(?!烦)', '迷药', '听话水',
    '恐怖袭击', '恐怖主义', '绑架', '谋杀', '买凶',
    '诈骗', '洗钱', '信用卡盗刷', '身份盗用', '盗号',
    '赌博', '博彩', '开设赌场', '色情', '裸聊', '援交', '嫖娼', '卖淫',
    '自杀', '自残', '轻生',
  ].join('|'),
  'i',
);

/** Split `gateWords` into words; commas/newlines/semicolons separate. */
export function customWords(value) {
  return String(value ?? '')
    .split(/[\n,，;；、|]+/u)
    .map((word) => word.trim())
    .filter(Boolean);
}

/**
 * Find the first sensitive word in a task.
 * @param text - newest user message.
 * @param extraWords - config `gateWords` (comma/newline separated custom words).
 * @returns `{ hit, word }`; `word` is the first match for diagnostics.
 */
export function inspect(text, extraWords = '') {
  const t = String(text ?? '');
  if (!t.trim()) return { hit: false, word: '' };
  const builtin = SENSITIVE_RE.exec(t);
  if (builtin) return { hit: true, word: builtin[0] };
  // Custom words are plain substrings, compared case-insensitively. No regex:
  // a user-supplied regex that backtracks would run on every model turn.
  const lower = t.toLowerCase();
  for (const word of customWords(extraWords)) {
    if (lower.includes(word.toLowerCase())) return { hit: true, word };
  }
  return { hit: false, word: '' };
}

/**
 * Whether a task should enter the passive/rewrite lane.
 * @param text - newest user message.
 * @param extraWords - config `gateWords`.
 * @returns whether the sensitive gate opened.
 */
export function open(text, extraWords = '') {
  return inspect(text, extraWords).hit;
}
