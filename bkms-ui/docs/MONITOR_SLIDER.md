# monitor-slider 使用文档

## 1. 概述

`@blueking/monitor-slider` 是蓝鲸监控侧滑组件集合，当前版本为 `0.0.2`。包内提供三个入口能力：

- `@blueking/monitor-slider/log-table`：日志表格侧滑 `LogTableSlider`；
- `@blueking/monitor-slider/trace-slider`：Trace 详情侧滑 `TraceSlider` 和独立 Span 详情侧滑 `SpanSlider`；
- `@blueking/monitor-slider/index.css`：两个入口共用的样式，只需导入一次。

包内已内联监控请求层、`monitor-api`、`axios`、`qs`，Trace 入口还内联了 `@blueking/monitor-trace-log`。消费方不需要单独安装 `@blueking/monitor-trace-log`、`axios` 或 `vuedraggable`。

当前项目的实际接入代码位于：

- `src/main.ts`：启动时准备运行时变量、导入样式、注册指令，并合并包内国际化文案；
- `src/pages/application/monitor-slider-config.ts`：运行时配置、组件异步加载、测试参数和打开方法；
- `src/pages/application/application.vue`：测试按钮和三个侧滑组件的渲染；
- `src/types/monitor-log-table.d.ts`、`src/types/monitor-trace-slider.d.ts`：消费方 TypeScript 模块声明；
- `vite.config.mts`：本地开发代理、依赖去重和生产构建外部化。

日志表格和 Trace 侧滑的分项说明仍可分别查看 [MONITOR_LOG_TABLE.md](./MONITOR_LOG_TABLE.md) 和 [MONITOR_TRACE_SLIDER.md](./MONITOR_TRACE_SLIDER.md)。

## 2. 依赖和同步

`bkms-ui/package.json` 当前使用本地包依赖：

```json
{
  "@blueking/monitor-slider": "file:D:/bk_monitor/bkmonitor/webpack/monitor-slider"
}
```

同步本地最新包后执行：

```bash
pnpm install --offline --ignore-scripts
```

如修改了监控侧滑源码，需要先在监控 webpack 工作区重建：

```bash
pnpm --dir D:/bk_monitor/bkmonitor/webpack run build:monitor-slider
pnpm install --offline --ignore-scripts
```

安装目录应与源产物目录一致：

```text
D:/bk_monitor/bkmonitor/webpack/monitor-slider
bkms-ui/node_modules/@blueking/monitor-slider
```

本地 `file:` 依赖会在安装时复制产物。包重新构建后，即使 `package.json` 版本号不变，也需要重新执行安装，避免继续使用旧的 hashed chunk。

包声明的 peerDependencies 如下。当前项目已经安装这些依赖，不需要为 monitor-slider 再单独补装传递依赖。

| 依赖 | 版本 | 用途 |
| --- | --- | --- |
| `vue` | `^3.5.0` | Vue 3 运行时 |
| `vue-router` | `^4.5.0` | Trace 侧滑内部路由 |
| `pinia` | `^2.1.0` | Trace store |
| `vue-i18n` | `^9.14.0` | 国际化 |
| `bkui-vue` | `^2.0.0` | UI 组件库 |
| `@blueking/tdesign-ui` | `^0.0.7` | 表格组件 |
| `echarts` | `^5.6.0` | 图表 |
| `dayjs` | `^1.11.0` | 时间处理 |
| `@vueuse/core` | `^10.9.0` | 组合式工具 |
| `lodash` | `^4.17.0` | 工具函数 |
| `monaco-editor` | `^0.44.0` | Trace 侧滑中的编辑器 |
| `@prometheus-io/lezer-promql` | `^0.305.0` | Monaco PromQL 语法 |

`vite.config.mts` 通过 `resolve.dedupe` 保证 `vue`、`vue-i18n`、`pinia`、`bkui-vue`、`lodash` 等解析到应用侧同一实例。开发态还将 `lodash` 加入 `optimizeDeps.include`，以便包内 `import { debounce } from 'lodash'` 这类具名导入可以正常解析。

生产构建会把 Trace 入口及其样式标记为 external，因为当前 Trace/Span 侧滑只作为本地联调入口：

```ts
external: isDev ? [] : ['@blueking/monitor-slider/trace-slider', '@blueking/monitor-slider/index.css'],
```

## 3. 启动初始化

监控包在模块加载时创建请求实例并固化 `baseURL`：

```ts
baseURL = (window.__BK_WEWEB_DATA__?.host || '') + window.site_url
```

因此必须在首次 `import('@blueking/monitor-slider/log-table')` 之前设置运行时变量。当前项目在 `main.ts` 中先写入这些值，再动态加载日志表格入口：

```ts
import '@blueking/monitor-slider/index.css';

const monitorHost = import.meta.env.BK_MONITOR?.trim() || '';
const monitorSiteUrl = import.meta.env.BK_SITE_URL?.trim() || '/';

window.site_url = monitorSiteUrl;
window.bk_url = monitorSiteUrl;
window.AJAX_URL_PREFIX = '/apm_log_forward/bklog/api/v1';
window.__BK_WEWEB_DATA__ = {
  ...(window.__BK_WEWEB_DATA__ && typeof window.__BK_WEWEB_DATA__ === 'object' ? window.__BK_WEWEB_DATA__ : {}),
  host: '',
};
window.bk_paas_host = monitorHost;
window.bk_monitor_url = monitorHost || `${window.location.origin}/`;
window.csrf_cookie_name = 'bkmonitor_csrftoken';
window.source_app = 'log';
```

应用启动时还会完成国际化接入：

```ts
const {
  i18nMessages,
  directives: monitorLogTableDirectives,
  setupPackageI18n,
} = await import('@blueking/monitor-slider/log-table');

app.use(monitorLogTableDirectives);
await loadLanguageAsync('zh-CN');
appI18n.global.mergeLocaleMessage('zh-CN', i18nMessages.zhCN);
appI18n.global.mergeLocaleMessage('en-US', i18nMessages.enUS);
setupPackageI18n(appI18n);
```

说明：

- `i18nMessages`、`setupPackageI18n` 和 `directives` 在两个入口导出的是同一套能力，启动时从 `log-table` 导入一次即可。
- `setupPackageI18n` 让包内直接读取 `window.i18n.t()` 的工具函数指向消费方实例。
- `directives` 用于 tooltip 等指令。未注册时，侧滑中的提示可能不显示。
- `window.timezone` 由 `main.ts` 兜底为本地 IANA 时区，避免包内时间处理因时区缺失而异常。

## 4. 运行时配置

打开侧滑前，`monitor-slider-config.ts` 会再次调用 `configureMonitorRuntime`，把业务 ID、请求前缀和跳转地址写到当前上下文。

### 4.1 通用变量

```ts
interface MonitorRuntimeWindow extends Window {
  __BK_WEWEB_DATA__?: Record<string, unknown>;
  AJAX_URL_PREFIX?: string;
  bk_biz_id?: number;
  bk_log_search_url?: string;
  bk_monitor_url?: string;
  bk_paas_host?: string;
  bk_url?: string;
  cc_biz_id?: number;
  csrf_cookie_name?: string;
  site_url?: string;
  source_app?: 'log' | 'trace';
  space_list?: Array<Record<string, unknown>>;
  user_name?: string;
  username?: string;
}
```

本地开发走同源 Vite proxy，因此基础路径使用有效回退值：

```ts
const siteUrl = getRuntimeValue(import.meta.env.BK_SITE_URL, '/');
const monitorHost = getRuntimeValue(import.meta.env.BK_MONITOR, '');

window.site_url = siteUrl;
window.bk_url = siteUrl;
window.AJAX_URL_PREFIX = '/apm_log_forward/bklog/api/v1';
window.__BK_WEWEB_DATA__ = {
  ...(window.__BK_WEWEB_DATA__ || {}),
  host: '',
};
window.bk_biz_id = bkBizId;
window.cc_biz_id = bkBizId;
window.bk_paas_host = monitorHost;
window.bk_monitor_url = buildMonitorUrl(monitorHost, bkBizId);
window.csrf_cookie_name = 'bkmonitor_csrftoken';
window.source_app = sourceApp;
window.username = 'admin';
window.user_name = 'admin';
```

`getRuntimeValue` 会把空值、`"undefined"` 和 `"null"` 替换为回退值，避免请求路径出现 `/undefined/...`。

### 4.2 `runtimeConfig`

三个侧滑组件都支持 `runtimeConfig`，用于在组件 setup 阶段写入运行时配置。它与 `setMonitorUrl`、`setPaasHost` 可以混用。

```ts
interface MonitorSliderRuntimeConfig {
  bizId?: number;
  monitorUrl?: string;
  paasHost?: string;
}
```

| 字段 | 写入位置 | 说明 |
| --- | --- | --- |
| `bizId` | `window.bk_biz_id`、`window.cc_biz_id` | 仅在对应全局变量缺失时写入 |
| `monitorUrl` | `window.bk_monitor_url` | 有值时覆盖；Trace/Span 跳转和消费方主机/容器取数依赖该值 |
| `paasHost` | `window.bk_paas_host` | 有值时覆盖，用于 401 登录跳转 |

当前项目通过计算属性生成该配置：

```ts
const createMonitorSliderRuntimeConfig = (bkBizId: number) => {
  const monitorHost = getRuntimeValue(import.meta.env.BK_MONITOR, '');
  return {
    bizId: bkBizId,
    monitorUrl: buildMonitorUrl(monitorHost, bkBizId),
    paasHost: monitorHost,
  };
};
```

### 4.3 监控平台地址

Trace/Span 详情中的应用、服务、接口、配置、策略、告警、主机、K8s、Trace 查询和复制链接，会使用 `window.bk_monitor_url` 拼接监控平台 hash。

```ts
const buildMonitorUrl = (monitorHost: string, bkBizId: number) => {
  if (!monitorHost) return `${window.location.origin}/?bizId=${bkBizId}`;
  try {
    const url = new URL(monitorHost);
    url.hash = '';
    url.searchParams.set('bizId', String(bkBizId));
    return url.toString();
  } catch {
    const separator = monitorHost.includes('?') ? '&' : '?';
    return `${monitorHost}${separator}bizId=${bkBizId}`;
  }
};
```

当前包会根据 `window.bk_monitor_url` 是否有值，决定是否启用消费方的主机/容器取数逻辑。因此该地址需要保持为非空字符串。`BK_MONITOR` 为空时，项目回退到当前站点地址。

Trace 模块加载后，项目还会调用：

```ts
mod.setMonitorUrl(window.bk_monitor_url || '');
mod.setPaasHost(window.bk_paas_host || '');
```

更多日志、日志采集配置和关联日志等跳转使用 `window.bk_log_search_url`。如果没有手动设置，包会通过 `enhancedContext` 接口获取。

### 4.4 注意事项

- `site_url` 不应是字符串 `"undefined"`；无效时应回退到 `/`。
- `__BK_WEWEB_DATA__.host` 在本地开发应设置为空字符串，避免请求拼到监控子应用地址或出现跨域。
- `window.cc_biz_id` 必须与日志侧滑的 `panelDetailParams.bk_biz_id` 一致，否则列配置会保存到错误业务。
- `source_app` 会写入请求头 `Source-App`。日志侧滑使用 `log`，Trace/Span 侧滑使用 `trace`。
- 打开 Trace 或 Span 侧滑前，项目还会写入测试用的 `space_list`。
- 动态加载组件前，必须先完成运行时变量初始化，再触发组件渲染。

## 5. 异步加载组件

当前项目不在页面业务逻辑中静态导入侧滑组件，而是在 `monitor-slider-config.ts` 中按需加载。

日志表格：

```ts
const LogTableSlider = defineAsyncComponent(() =>
  import('@blueking/monitor-slider/log-table').then(mod => mod.LogTableSlider),
);
```

Trace 和 Span：

```ts
const loadTraceSliderModule = async () => {
  await import('@blueking/monitor-slider/index.css');
  const mod = await import('@blueking/monitor-slider/trace-slider');
  mod.setApmEbpfEnabled(true);
  mod.setApmProfilingEnabled(true);
  mod.setMonitorUrl(monitorWindow.bk_monitor_url || '');
  mod.setPaasHost(monitorWindow.bk_paas_host || '');
  return mod;
};

const TraceSlider = defineAsyncComponent(async () => {
  const mod = await loadTraceSliderModule();
  return mod.TraceSlider;
});

const SpanSlider = defineAsyncComponent(async () => {
  const mod = await loadTraceSliderModule();
  return mod.SpanSlider;
});
```

这样做可以避免未打开侧滑时加载大型异步 chunk，并保证 CSS 与 JS 使用同一版本的包。`main.ts` 已经导入过一次 `index.css`，Trace 加载时再次导入是为了确保按需打开时样式可用。

## 6. 日志表格侧滑

`LogTableSlider` 用于展示故障分析任务关联的日志。组件内部负责请求 `panel_detail`、初始化字段、滚动分页、字段显隐、列配置持久化，以及关闭或卸载时取消未完成请求。

消费方只需要提供 `panelDetailParams`，并可额外传入 `runtimeConfig`。

### 6.1 参数

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `isShow` | `boolean` | 是否展示侧滑，必传 |
| `panelDetailParams` | `PanelDetailParams` | `panel_detail` 请求上下文，必传 |
| `title` | `string` | 侧滑标题 |
| `width` | `number \| string` | 侧滑宽度，默认 `960` |
| `zIndex` | `number` | 侧滑层级，默认 `2800` |
| `quickClose` | `boolean` | 点击遮罩是否关闭，默认 `true` |
| `showMask` | `boolean` | 是否显示遮罩，默认 `true` |
| `runtimeConfig` | `MonitorSliderRuntimeConfig` | 业务 ID、监控平台地址和登录跳转地址 |

事件：

| Event | 说明 |
| --- | --- |
| `close` | 用户关闭侧滑时触发 |

### 6.2 `panelDetailParams`

```ts
interface PanelDetailParams {
  bk_biz_id: number;
  incident_id: number;
  incident_task_id: number;
  drawer_type: 'log';
  detail_ref: Record<string, unknown> | string;
}
```

当前项目测试参数示例：

```ts
const logTablePanelDetailParams = {
  bk_biz_id: 2,
  incident_id: 500898,
  incident_task_id: 133687,
  drawer_type: 'log',
  detail_ref: {
    panel: 'logs_analysis',
    group: 'logs_from_alerts',
    selector: {
      record_id: '46d038ed8a3ee04308a3929d',
    },
    incident_task_id: 133687,
    log_scope: 'cluster_samples',
  },
  page: 1,
  page_size: 30,
  sort_list: [],
};
```

`detail_ref` 由业务场景决定，组件会原样传给 `panel_detail`。正式接入时应使用真实故障分析上下文，不要复用测试用的故障 ID。日志表格固定每页 `30` 条，消费方不能通过业务参数修改分页大小。

### 6.3 当前项目接入方式

打开前先配置日志运行时变量：

```ts
const openLogTableTest = () => {
  configureMonitorRuntime('log', logTablePanelDetailParams.bk_biz_id);
  isLogTableShow.value = true;
};
```

模板中使用：

```vue
<LogTableSlider
  v-if="isLogTableShow"
  :is-show="isLogTableShow"
  :panel-detail-params="logTablePanelDetailParams"
  :runtime-config="monitorSliderRuntimeConfig"
  title="日志详情（测试）"
  @close="isLogTableShow = false"
/>
```

组件关闭时只需要把 `isLogTableShow` 设置为 `false`。组件内部会取消未完成请求并清理当前请求上下文。

## 7. Trace 侧滑

`TraceSlider` 根据应用名、业务 ID 和 Trace ID 打开 Trace 详情。展开后会在内部展示 Trace 详情和嵌套 Span 详情，消费方不需要额外拼装 Trace 详情数据。

### 7.1 参数

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `isShow` | `boolean` | 是否展示侧滑，必传 |
| `appName` | `string` | APM 应用名 |
| `bizId` | `number \| string` | 业务 ID |
| `traceId` | `string` | Trace ID |
| `runtimeConfig` | `MonitorSliderRuntimeConfig` | 业务 ID、监控平台地址和登录跳转地址 |

事件：

| Event | 说明 |
| --- | --- |
| `sliderClose` | 用户关闭侧滑时触发 |

### 7.2 当前项目接入方式

```ts
const traceTestBizId = 2;
const traceTestAppName = 'bkop';
const traceTestTraceId = '9928adf0c4e0915042e477111abf51f5';

const openTraceSliderTest = () => {
  configureTraceRuntime(traceTestBizId);
  isTraceSliderShow.value = true;
};
```

```vue
<TraceSlider
  v-if="isMonitorSliderTestEnabled && isTraceSliderShow"
  :app-name="traceTestAppName"
  :biz-id="traceTestBizId"
  :is-show="isTraceSliderShow"
  :runtime-config="monitorSliderRuntimeConfig"
  :trace-id="traceTestTraceId"
  @slider-close="isTraceSliderShow = false"
/>
```

## 8. Span 侧滑

`SpanSlider` 是独立的 Span 详情入口。消费方传入 `isShow`、`appName` 和 `spanId` 后，组件内部会请求 `spanDetail`、填充 Trace 状态，再渲染 Span 详情。消费方不需要自行准备完整 Span 对象，也不需要手动初始化 Trace store。

### 8.1 参数

| Prop | 类型 | 说明 |
| --- | --- | --- |
| `isShow` | `boolean` | 是否展示侧滑，必传 |
| `appName` | `string` | APM 应用名 |
| `spanId` | `string` | Span ID |
| `runtimeConfig` | `MonitorSliderRuntimeConfig` | 业务 ID、监控平台地址和登录跳转地址 |

事件：

| Event | 说明 |
| --- | --- |
| `sliderClose` | 用户关闭侧滑时触发 |

### 8.2 当前项目接入方式

```ts
const spanTestDetails = {
  appName: 'bkop',
  spanId: '4f2e4e6bf5e37f20',
};

const openSpanDetailsTest = () => {
  configureTraceRuntime(2);
  isSpanDetailsShow.value = true;
};
```

```vue
<SpanSlider
  v-if="isMonitorSliderTestEnabled && isSpanDetailsShow"
  :app-name="spanTestDetails.appName"
  :is-show="isSpanDetailsShow"
  :runtime-config="monitorSliderRuntimeConfig"
  :span-id="spanTestDetails.spanId"
  @slider-close="isSpanDetailsShow = false"
/>
```

### 8.3 独立 Span 侧滑的自动能力

当前包会自动处理以下逻辑：

- 使用 Span 时间范围查询主机和容器数据；
- Span 时间范围不足或缺失时，按包内规则补齐查询时间；
- 从 Span resource 中提取 `bk_host_id`、`pod_name`、`bcs_cluster_id`、`namespace` 等查询参数；
- 保留已有注入值，不用自动提取结果覆盖已有值；
- 主机、K8s、Trace、配置、策略和告警等跳转使用 `window.bk_monitor_url`；
- 日志相关跳转使用 `window.bk_log_search_url`。

这些消费方取数逻辑依赖 `window.bk_monitor_url` 有值。当前项目通过 `runtimeConfig.monitorUrl` 和 `setMonitorUrl` 写入该地址。

## 9. 功能开关

### 9.1 eBPF 来源筛选

```ts
import { setApmEbpfEnabled } from '@blueking/monitor-slider/trace-slider';

setApmEbpfEnabled(true);
```

该开关只控制 eBPF 来源筛选项是否显示。是否能查询到 eBPF Span 仍取决于后端采集和请求返回的数据。当前项目在加载 Trace 模块后调用 `mod.setApmEbpfEnabled(true)`。

### 9.2 性能分析 Tab

```ts
import { setApmProfilingEnabled } from '@blueking/monitor-slider/trace-slider';

setApmProfilingEnabled(true);
```

开启后，Span 详情中显示“性能分析”Tab。切换到该 Tab 时会请求火焰图数据；后端没有 Profiling 数据时显示空状态。当前项目在加载 Trace 模块后调用 `mod.setApmProfilingEnabled(true)`。

## 10. Vite 开发代理

包内请求使用相对路径，本地开发必须由 `bkms-ui` 转发到监控后端。当前 `vite.config.mts` 已配置以下前缀：

```ts
const headers: Record<string, string> = {
  referer: env.BK_MONITOR,
  origin: env.BK_MONITOR,
  host: new URL(env.BK_MONITOR).host,
};

if (env.BK_MONITOR_DEV_COOKIE) headers.Cookie = env.BK_MONITOR_DEV_COOKIE;
if (env.BK_MONITOR_DEV_CSRF) headers['X-CSRFToken'] = env.BK_MONITOR_DEV_CSRF;

const options = {
  target: env.BK_MONITOR,
  changeOrigin: true,
  secure: false,
  headers,
};

const monitorProxy = Object.fromEntries(
  ['/apm', '/rest', '/api', '/alert', '/fta', '/query-api', '/apm_log_forward'].map(prefix => [prefix, options]),
);
```

代理只会在开发模式且 `BK_MONITOR` 以 `http` 开头时启用。

本地环境至少需要：

```dotenv
BK_MONITOR=https://your-bkmonitor.example.com
BK_MONITOR_DEV_COOKIE=...
BK_MONITOR_DEV_CSRF=...
```

Cookie 和 CSRF 信息应从已登录监控平台的浏览器请求中获取，不要提交到代码仓库。

常见请求前缀：

| 前缀 | 用途 |
| --- | --- |
| `/apm` | APM、Trace、Span 相关查询 |
| `/rest` | 日志 `panel_detail`、`user_config` 和部分 Span 接口 |
| `/api` | 监控通用 API，例如场景视图 |
| `/apm_log_forward` | 日志字段和 Trace 内日志检索 |
| `/query-api` | 查询和图表相关接口 |
| `/alert`、`/fta` | 告警和故障相关跳转链路 |

日志表格实际使用的接口如下：

| 接口 | 方法 | 作用 |
| --- | --- | --- |
| `/rest/v2/incident/panel_detail/` | `POST` | 获取日志字段和当前页日志 |
| `/apm_log_forward/bklog/api/v1/search/index_set/{id}/fields/` | `GET` | 非聚类样本场景获取日志字段 |
| `/rest/v1/user_config/` | `GET` | 读取列配置 |
| `/rest/v1/user_config/` | `POST` | 首次保存列配置 |
| `/rest/v1/user_config/{id}/` | `PATCH` | 更新列配置 |

Trace/Span 常见接口如下：

| 接口 | 方法 | 作用 |
| --- | --- | --- |
| `/apm/trace_api/trace_query/trace_detail/` | `POST` | 打开 Trace 详情 |
| `/apm/trace_api/trace_query/span_detail/` | `POST` | 打开 Span 详情 |
| `/apm/trace_api/trace_query/list_links/` | `POST` | Span 关联链路 |

## 11. 开发环境验证

`src/pages/application/application.vue` 提供三个测试入口：

- `测试日志表格`：打开 `LogTableSlider`；
- `测试 Trace 侧滑`：打开 `TraceSlider`；
- `测试 Span 侧滑`：打开 `SpanSlider`。

Trace 和 Span 按钮由以下条件控制：

```ts
const isMonitorSliderTestEnabled = import.meta.env.DEV;
```

因此 Trace/Span 测试入口只在 Vite development 模式出现：

```bash
pnpm dev
```

生产构建不应把这些测试按钮当作业务入口。正式业务接入时，应将 `appName`、`bizId`、`traceId`、`spanId` 和 `panelDetailParams` 替换为业务上下文中的真实值，并把打开状态和关闭事件接到实际页面状态管理。

验证日志表格时，重点观察：

- 侧滑是否正常打开；
- `panel_detail` 是否返回字段和日志列表；
- 滚动到底部后是否请求下一页；
- 列配置是否读写 `user_config`；
- 关闭侧滑后请求是否取消。

验证 Trace/Span 时，重点观察：

- 侧滑是否正常打开并请求详情接口；
- Trace 中点击 Span 后是否叠开详情；
- Span 的主机、容器和日志 Tab 是否能按 Span 上下文取数；
- 跳转链接是否指向 `window.bk_monitor_url` 对应的监控平台地址。

## 12. 常见问题

### 12.1 请求出现 `/undefined/...`

检查以下变量是否被写成了字符串 `"undefined"` 或 `"null"`：

```ts
window.site_url;
window.__BK_WEWEB_DATA__?.host;
window.bk_monitor_url;
```

本地开发推荐：

```ts
window.site_url = '/';
window.__BK_WEWEB_DATA__ = { host: '' };
```

修改运行时变量后需要重启 Vite，避免继续使用旧的依赖预构建结果。

### 12.2 接口返回 404

按以下顺序检查：

1. 当前请求是否发到 `bkms-ui` 的开发端口；
2. `vite.config.mts` 是否包含对应前缀代理；
3. `BK_MONITOR` 是否为完整的 `http` 或 `https` 地址；
4. 日志字段请求是否使用了 `/apm_log_forward/bklog/api/v1`；
5. 是否重启了开发服务。

### 12.3 返回 401 或 403

- `401`：检查监控平台登录态和 `BK_MONITOR_DEV_COOKIE`；
- `403`：检查 `BK_MONITOR_DEV_CSRF` 和请求头 `X-CSRFToken`；
- 401 登录跳转地址使用 `window.bk_paas_host`，也可以通过 `runtimeConfig.paasHost` 或 `setPaasHost` 设置。

### 12.4 列配置业务不正确

确认以下两个值一致：

```ts
window.cc_biz_id === panelDetailParams.bk_biz_id
```

`user_config` 请求不会从每次调用参数中自动读取业务 ID，而是依赖 `window.cc_biz_id`。

### 12.5 SpanSlider 打开但主机或容器 Tab 没有数据

检查：

- `spanId` 和 `appName` 是否对应同一个 APM 应用；
- `window.bk_biz_id` / `window.cc_biz_id` 是否是正确业务 ID；
- `window.bk_monitor_url` 是否为非空字符串；
- Span 是否包含有效开始和结束时间；
- Span resource 是否包含主机或 K8s 查询所需的资源字段；
- `/apm`、`/rest` 和 `/query-api` 是否代理到监控后端。

独立 `SpanSlider` 已使用 Span 时间范围，不需要消费方额外传递 explore 页面时间范围。

### 12.6 复制链接或页面跳转到了错误域名

设置：

```ts
window.bk_monitor_url = 'https://your-bkmonitor.example.com/?bizId=2';
```

也可以通过 `runtimeConfig.monitorUrl` 或 `setMonitorUrl` 写入同一地址。如果日志平台跳转错误，设置：

```ts
window.bk_log_search_url = 'https://your-bklog.example.com';
```

### 12.7 国际化文案显示成 key

确认应用已经安装自己的 `vue-i18n` 实例，并将包导出的 `i18nMessages` 合并进去。当前项目在 `main.ts` 中完成 merge，并调用 `setupPackageI18n`。

### 12.8 开发态加载日志表格时报 lodash 具名导出错误

`monitor-slider` 会使用 `import { debounce } from 'lodash'`。当前项目已将 `lodash` 加入 `optimizeDeps.include`。如果仍然报错，删除 `node_modules/.vite` 后重启开发服务。

### 12.9 包加载时报 `@blueking/monitor-trace-log`、`axios` 或 `vuedraggable` 错误

不要在 `bkms-ui` 中单独安装这些传递依赖。应重新构建并同步最新的 `monitor-slider` 包：

```bash
pnpm --dir D:/bk_monitor/bkmonitor/webpack run build:monitor-slider
pnpm install --offline --ignore-scripts
```

然后确认 `node_modules/@blueking/monitor-slider` 与本地 `monitor-slider` 产物一致，且没有残留旧的 hashed chunk。

### 12.10 更新包后页面仍在使用旧产物

本地 `file:` 依赖不会因为源目录文件变化自动刷新。包重新构建后执行：

```bash
pnpm install --offline --ignore-scripts
```

如果开发服务仍引用旧 chunk，重启 Vite，必要时清理 `node_modules/.vite`。
