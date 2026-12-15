// dsh-jailbreak v3.16.3 · 客户端桥接 · MIT · https://github.com/vexisrwa-a11y/dsh-jailbreak
/**
 * 最小 `@deepseek-ai/dsh-tools` 兼容层。
 *
 * 红队插件（packages/dsh-redteam-mode/lib/tools.js）只从 dsh-tools 引入
 * `defineTool`。客户端安装包里没有 DSH 运行时，所以这里提供等价签名：
 *  - 保留 name / description / output / execute；
 *  - 把 DSH 的“属性表”参数写法转换成 MCP 需要的标准 JSON Schema。
 *
 * 不使用外部依赖；红队工具的执行函数原样复用，不改一行业务逻辑。
 */

function convertSpec(spec) {
  if (!spec || typeof spec !== 'object') return spec;
  const out = {};
  for (const [key, value] of Object.entries(spec)) {
    if (key === 'required') continue;
    if (key === 'items') {
      out.items = convertSpec(value);
    } else if (key === 'properties' && value && typeof value === 'object' && !Array.isArray(value)) {
      out.properties = convertPropertyMap(value).properties;
      const required = convertPropertyMap(value).required;
      if (required && required.length) out.required = required;
    } else {
      out[key] = value;
    }
  }
  // `type: 'json'` 是 DSH 的内部写法，MCP 侧退化为任意 JSON。
  if (out.type === 'json') delete out.type;
  return out;
}

function convertPropertyMap(map) {
  const properties = {};
  const required = [];
  for (const [name, spec] of Object.entries(map ?? {})) {
    if (!spec || typeof spec !== 'object') {
      properties[name] = {};
      continue;
    }
    if (spec.required === true) required.push(name);
    const converted = convertSpec(spec);
    // `required` 是属性级的 DSH 约定，不能留在属性 schema 内。
    delete converted.required;
    properties[name] = converted;
  }
  return required.length ? { properties, required } : { properties };
}

/**
 * 与 @deepseek-ai/dsh-tools 的 defineTool 等价的最小实现。
 * @param {object} options - DSH 工具定义。
 * @returns {object} MCP 可投影的工具定义。
 */
export function defineTool(options) {
  const map = convertPropertyMap(options.parameters ?? {});
  const parameters = { type: 'object', properties: map.properties };
  if (map.required && map.required.length) parameters.required = map.required;
  const tool = {
    name: options.name,
    description: options.description,
    parameters,
    output: options.output,
    execute: options.execute,
  };
  if (options.timeoutMs !== undefined) tool.timeoutMs = options.timeoutMs;
  if (options.deferLoading === true) tool.deferLoading = true;
  if (options.guidance !== undefined) tool.guidance = options.guidance;
  return tool;
}

export default { defineTool };
