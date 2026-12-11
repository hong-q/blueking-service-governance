# Trace 侧滑与 Span 侧滑使用文档

## 1. 概述

`@blueking/monitor-slider/trace-slider` 为 Vue 3 应用提供两类监控侧滑：

- `TraceSlider`：根据应用名、业务 ID 和 Trace ID 打开 Trace 详情侧滑；
- `SpanSlider`：根据应用名、业务 ID 和 Span ID 打开独立 Span 详情侧滑。

当前项目的测试接入位于：

- `src/pages/application/monitor-slider-config.ts`：运行时变量、组件异步加载、测试 Trace/Span 参数和打开方法；
- `src/pages/application/application.vue`：测试按钮和两个侧滑组件的渲染；
- `src/types/monitor-trace-slider.d.ts`：消费方 TypeScript 模块声明；
- `vite.config.mts`：监控后端开发代理。

Trace 包内部已内联 `monitor-api`、`monitor-common`、`monitor-static`、`axios`、`qs` 和 `@blueking/monitor-trace-log`。消费方不需要单独安装 `@blueking/monitor-trace-log`、`axios` 或 `vuedraggable`。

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

如修改了 `D:/bk_monitor/bkmonitor/webpack/src/trace` 源码，需要先在监控 webpack 工作区重建：

```bash
pnpm --dir D:/bk_monitor/bkmonitor/webpack run build:monitor-slider
pnpm install --offline --ignore-scripts
```

安装目录应与源产物目录一致：

```text
D:/bk_monitor/bkmonitor/webpack/monitor-slider
bkms-ui/node_modules/@blueking/monitor-slider
```

## 3. 运行时全局变量

Trace 包会在模块加载和组件初始化过程中读取多个 `window` 全局变量。由于组件采用动态异步加载，本项目在打开侧滑之前调用 `configureMonitorRuntime`，确保变量已经准备完成。

### 3.1 通用变量

```ts
interface MonitorRuntimeWindow extends Window {
  __BK_WEWEB_DATA__?: Record<string, unknown>;
  AJAX_URL_PREFIX?: string;
  apm_ebpf_enabled?: boolean;
  bk_biz_id?: number;
  bk_log_search_url?: string;
  bk_monitor_url?: string;
  bk_paas_host?: string;
  bk_url?: string;
  cc_biz_id?: number;
  csrf_cookie_name?: string;
  enable_apm_profiling?: boolean;
  site_url?: string;
  source_app?: 'log' | 'trace';
  space_list?: Array<Record<string, unknown>>;
  user_name?: string;
  username?: string;
}
```

本地开发使用同源 Vite proxy，因此基础路径配置为：

```ts
const siteUrl = import.meta.env.BK_SITE_URL || '/';

window.site_url = siteUrl;
window.bk_url = siteUrl;
window.__BK_WEWEB_DATA__ = {
  ...(window.__BK_WEWEB_DATA__ || {}),
  host: '',
};
window.bk_biz_id = bkBizId;
window.cc_biz_id = bkBizId;
window.bk_paas_host = import.meta.env.BK_MONITOR || '';
window.csrf_cookie_name = 'bkmonitor_csrftoken';
window.source_app = 'trace';
window.username = 'admin';
window.user_name = 'admin';
```

### 3.2 日志请求前缀

最新 Trace 包中的日志模块使用 `window.AJAX_URL_PREFIX` 作为日志接口前缀。项目在 Trace 包加载前设置：

```ts
window.AJAX_URL_PREFIX = '/apm_log_forward/bklog/api/v1';
```

该配置用于避免日志字段和日志检索请求回退到 `/api/v1`，否则可能出现 404。

### 3.3 监控和日志跳转地址

Trace/Span 详情中的应用、服务、接口、配置、策略、告警、主机、K8s、Trace 查询和复制链接，会使用 `window.bk_monitor_url` 拼接监控平台 hash。

```ts
const buildMonitorUrl = (monitorHost: string, bkBizId: number) => {
  const url = new URL(monitorHost);
  url.hash = '';
  url.searchParams.set('bizId', String(bkBizId));
  return url.toString();
};

window.bk_monitor_url = buildMonitorUrl(import.meta.env.BK_MONITOR, bkBizId);
```

更多日志、日志采集配置和关联日志等跳转使用 `window.bk_log_search_url`。如果没有手动设置，包会尝试通过 `enhancedContext` 接口获取；建议消费方在明确知道日志平台地址时显式设置。

注意：`BK_MONITOR`、`BK_SITE_URL` 等环境变量如果为空、`"undefined"` 或 `"null"`，应使用有效的回退值，不能把这些字符串直接写入 `window.site_url` 或 `window.__BK_WEWEB_DATA__.host`。

## 4. 异步加载组件

当前项目在 `monitor-slider-config.ts` 中按需加载 Trace 包：

```ts
import { defineAsyncComponent } from 'vue';

const loadTraceSliderModule = async () => {
  await import('@blueking/monitor-slider/index.css');
  const mod = await import('@blueking/monitor-slider/trace-slider');
  mod.setApmEbpfEnabled(true);
  mod.setApmProfilingEnabled(true);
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

这样做有两个目的：

1. 未打开侧滑时不加载 Trace 包和大型异步 chunk；
2. 统一设置 `window` 运行时变量，并确保 CSS 与 JS 使用相同版本的包。

## 5. Trace 侧滑

### 5.1 参数

`TraceSlider` 的主要参数：

| Prop            | 类型               | 说明               |
| --------------- | ------------------ | ------------------ |
| `isShow`        | `boolean`          | 是否展示侧滑，必传 |
| `appName`       | `string`           | APM 应用名         |
| `bizId`         | `number \| string` | 业务 ID            |
| `traceId`       | `string`           | Trace ID           |
| `runtimeConfig` | `object`           | 业务 ID、监控平台地址和登录跳转地址 |

事件：

| Event         | 说明               |
| ------------- | ------------------ |
| `sliderClose` | 用户关闭侧滑时触发 |

### 5.2 当前项目接入方式

打开 Trace 侧滑前先配置 Trace 运行时变量：

```ts
const traceTestBizId = 2;
const traceTestAppName = 'bkop';
const traceTestTraceId = '9928adf0c4e0915042e477111abf51f5';

const openTraceSliderTest = () => {
  configureTraceRuntime(traceTestBizId);
  isTraceSliderShow.value = true;
};
```

模板中使用：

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

`TraceSlider` 展开后会在内部展示 Trace 详情和嵌套 Span 详情，消费方不需要额外拼装 Trace 详情数据。

## 6. Span 侧滑

### 6.1 SpanSlider 与 SpanDetails 的区别

当前最新包对外提供 `SpanSlider`。它是独立的 Span 侧滑入口，消费方只需传入：

- `isShow`；
- `appName`；
- `spanId`。

`SpanSlider` 内部会请求 `spanDetail` 接口获取 Span 数据、填充 Trace 状态，再渲染 Span 详情。

消费方不需要自行准备完整 Span 对象，也不需要手动初始化 Trace store。

### 6.2 参数

| Prop            | 类型      | 说明               |
| --------------- | --------- | ------------------ |
| `isShow`        | `boolean` | 是否展示侧滑，必传 |
| `appName`       | `string`  | APM 应用名         |
| `spanId`        | `string`  | Span ID            |
| `runtimeConfig` | `object`  | 业务 ID、监控平台地址和登录跳转地址 |

事件：

| Event         | 说明               |
| ------------- | ------------------ |
| `sliderClose` | 用户关闭侧滑时触发 |

### 6.3 当前项目接入方式

测试参数：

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

模板中使用：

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

### 6.4 独立 Span 侧滑的自动能力

最新包会自动处理以下逻辑：

- 使用 Span 时间范围查询主机和容器数据；
- Span 时间范围不足或缺失时按包内规则补齐查询时间；
- 从 Span resource 中提取 `bk_host_id`、`pod_name`、`bcs_cluster_id`、`namespace` 等查询参数；
- 保留已有注入值，不用自动提取结果覆盖已有值；
- 主机、K8s、Trace、配置、策略和告警等跳转使用 `window.bk_monitor_url`；
- 日志相关跳转使用 `window.bk_log_search_url`。
- 最新包仅在 `window.bk_monitor_url` 有值时启用消费方的主机/容器取数逻辑；本项目通过 `runtimeConfig.monitorUrl` 和 `setMonitorUrl` 写入该地址。`BK_MONITOR` 为空时回退到当前站点地址，避免主机/容器 Tab 按监控主站逻辑查询。

## 7. 功能开关

### 7.1 eBPF 来源筛选

通过包导出的函数配置：

```ts
import { setApmEbpfEnabled } from '@blueking/monitor-slider/trace-slider';

setApmEbpfEnabled(true);
```

该开关只控制 eBPF 来源筛选项是否显示。是否能查询到 eBPF Span 仍取决于后端采集和请求返回的数据。

当前项目测试入口调用：

```ts
mod.setApmEbpfEnabled(true);
```

### 7.2 性能分析 Tab

通过包导出的函数配置：

```ts
import { setApmProfilingEnabled } from '@blueking/monitor-slider/trace-slider';

setApmProfilingEnabled(true);
```

开启后，Span 详情中显示“性能分析”Tab。切换到该 Tab 时会请求火焰图数据；后端没有 Profiling 数据时显示空状态，不应将其误判为前端加载失败。

当前项目测试入口调用：

```ts
mod.setApmProfilingEnabled(true);
```

## 8. Vite 开发代理

Trace/Span 包通过相对路径请求监控后端，本地开发需要代理到 `BK_MONITOR`：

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

本地环境至少需要：

```dotenv
BK_MONITOR=https://your-bkmonitor.example.com
BK_MONITOR_DEV_COOKIE=...
BK_MONITOR_DEV_CSRF=...
```

Cookie 和 CSRF 信息应从已登录监控平台的浏览器请求中获取，不要提交到代码仓库。

Trace/Span 常见请求前缀：

| 前缀               | 用途                            |
| ------------------ | ------------------------------- |
| `/apm`             | APM、Trace、Span 相关查询       |
| `/rest`            | 监控 REST 接口、Span 详情等接口 |
| `/api`             | 监控通用 API                    |
| `/apm_log_forward` | Trace 内日志和日志字段查询      |
| `/query-api`       | 查询和图表相关接口              |

## 9. 当前项目测试入口

`src/pages/application/application.vue` 在开发环境显示三个监控测试按钮：

- `测试日志表格`：打开 `LogTableSlider`；
- `测试 Trace 侧滑`：打开 `TraceSlider`；
- `测试 Span 侧滑`：打开 `SpanSlider`。

相关按钮由以下条件控制：

```ts
const isMonitorSliderTestEnabled = import.meta.env.DEV;
```

因此这些测试入口只在 Vite development 模式出现：

```bash
pnpm dev
```

生产构建不应把这些测试按钮当作业务入口。正式业务接入时，应将 `appName`、`bizId`、`traceId` 和 `spanId` 替换为业务上下文中的真实值，并把打开状态和关闭事件接到实际页面状态管理。

## 10. 常见问题

### 10.1 请求出现 `/undefined/...`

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

### 10.2 日志 Tab 或字段请求 404

检查：

1. `window.AJAX_URL_PREFIX` 是否在 Trace 包加载前设置；
2. 其值是否为 `/apm_log_forward/bklog/api/v1`；
3. `vite.config.mts` 是否配置 `/apm_log_forward`；
4. 请求是否错误回退到 `/api/v1`；
5. 是否重启了开发服务。

### 10.3 请求 401 或 403

- `401`：检查监控平台登录态和 `BK_MONITOR_DEV_COOKIE`；
- `403`：检查 `BK_MONITOR_DEV_CSRF` 和请求头 `X-CSRFToken`；
- 401 登录跳转地址使用 `window.bk_paas_host`。

### 10.4 SpanSlider 打开但主机或容器 Tab 没有数据

检查：

- `spanId` 和 `appName` 是否对应同一个 APM 应用；
- `window.bk_biz_id` / `window.cc_biz_id` 是否是正确业务 ID；
- Span 是否包含有效开始和结束时间；
- Span resource 是否包含主机或 K8s 查询所需的资源字段；
- `/apm`、`/rest` 和 `/query-api` 是否代理到监控后端。

独立 `SpanSlider` 已使用 Span 时间范围，不需要消费方额外传递 explore 页面时间范围。

### 10.5 复制链接或页面跳转到了错误域名

设置：

```ts
window.bk_monitor_url = 'https://your-bkmonitor.example.com/?bizId=2';
```

如果日志平台跳转错误，设置：

```ts
window.bk_log_search_url = 'https://your-bklog.example.com';
```

### 10.6 性能分析 Tab 没有显示

确认已经在加载包后调用：

```ts
setApmProfilingEnabled(true);
```

同时确认后端已开启 Profiling 采集。该开关只负责显示 Tab，不会生成后端 Profiling 数据。

### 10.7 包加载时报 `@blueking/monitor-trace-log`、`axios` 或 `vuedraggable` 错误

不要在 `bkms-ui` 中单独安装这些传递依赖。应重新构建并同步最新的 `monitor-slider` 包：

```bash
pnpm --dir D:/bk_monitor/bkmonitor/webpack run build:monitor-slider
pnpm install --offline --ignore-scripts
```

然后确认 `node_modules/@blueking/monitor-slider` 与本地 `monitor-slider` 产物一致。
