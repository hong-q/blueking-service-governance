# 日志表格侧滑使用文档

## 1. 概述

`@blueking/monitor-slider/log-table` 是蓝鲸监控日志表格侧滑组件，当前项目通过 `LogTableSlider` 展示故障分析任务关联的日志。

组件内部负责：

- 请求 `panel_detail` 获取日志数据；
- 根据返回结果初始化日志字段；
- 根据滚动位置请求下一页；
- 处理字段显隐和列配置；
- 通过 `user_config` 持久化用户列配置；
- 关闭侧滑或组件卸载时取消未完成请求。

消费方不再传入 `getTableData`、`getFieldsData`、`displayFields` 或 `sourceList` 等取数和列配置回调，只需要提供 `panelDetailParams`。

当前项目的实际接入代码位于：

- `src/pages/application/monitor-slider-config.ts`：运行时全局变量、异步加载和测试参数；
- `src/pages/application/application.vue`：组件渲染和关闭事件；
- `src/types/monitor-log-table.d.ts`：消费方 TypeScript 模块声明；
- `vite.config.mts`：本地开发代理配置。

## 2. 依赖

`bkms-ui/package.json` 使用本地包依赖：

```json
{
  "@blueking/monitor-slider": "file:D:/bk_monitor/bkmonitor/webpack/monitor-slider"
}
```

包内已内联监控请求层、`axios`、`qs` 及日志表格所需的监控模块。消费方不需要再安装或直接依赖 `@blueking/monitor-trace-log`。

安装或同步本地包后执行：

```bash
pnpm install --offline --ignore-scripts
```

## 3. 初始化运行时全局变量

监控包在模块加载时创建请求实例并固化 `baseURL`，所以必须在动态 `import('@blueking/monitor-slider/log-table')` 之前设置全局变量。

本项目使用 `configureMonitorRuntime` 统一配置：

```ts
interface MonitorRuntimeWindow extends Window {
  __BK_WEWEB_DATA__?: Record<string, unknown>;
  bk_biz_id?: number;
  bk_paas_host?: string;
  bk_url?: string;
  cc_biz_id?: number;
  csrf_cookie_name?: string;
  site_url?: string;
  source_app?: 'log' | 'trace';
  user_name?: string;
  username?: string;
}

const monitorWindow = window as MonitorRuntimeWindow;

const configureMonitorRuntime = (sourceApp: 'log' | 'trace', bkBizId: number) => {
  const siteUrl = import.meta.env.BK_SITE_URL || '/';

  monitorWindow.site_url = siteUrl;
  monitorWindow.bk_url = siteUrl;
  monitorWindow.__BK_WEWEB_DATA__ = {
    ...(monitorWindow.__BK_WEWEB_DATA__ || {}),
    // 本地开发走 bkms-ui 的同源 Vite proxy，不直接跨域访问监控地址。
    host: '',
  };
  monitorWindow.bk_biz_id = bkBizId;
  monitorWindow.cc_biz_id = bkBizId;
  monitorWindow.bk_paas_host = import.meta.env.BK_MONITOR || '';
  monitorWindow.csrf_cookie_name = 'bkmonitor_csrftoken';
  monitorWindow.source_app = sourceApp;
  monitorWindow.username = 'admin';
  monitorWindow.user_name = 'admin';
};

configureMonitorRuntime('log', 2);
```

### 注意事项

- `site_url` 不应是字符串 `"undefined"`；无效时应回退到 `/`。
- `__BK_WEWEB_DATA__.host` 本地开发应设置为空字符串，避免请求拼到监控子应用地址或出现跨域。
- `window.cc_biz_id` 必须与 `panelDetailParams.bk_biz_id` 一致，否则列配置会保存到错误业务。
- `source_app` 会写入请求头 `Source-App`。日志侧滑使用 `log`，Trace 侧滑使用 `trace`。
- 如果采用动态异步加载，初始化全局变量的代码必须先执行，再触发组件渲染。

## 4. 异步加载组件

当前项目不在页面入口静态导入监控包，而是在 `monitor-slider-config.ts` 中按需加载：

```ts
import { defineAsyncComponent } from 'vue';

const LogTableSlider = defineAsyncComponent(() =>
  import('@blueking/monitor-slider/log-table').then(mod => mod.LogTableSlider),
);
```

这样可以避免页面未打开日志侧滑时就初始化监控包，同时保证调用 `openLogTableTest` 时，全局变量已经准备完成。

如果项目还需要加载 Trace 侧滑，应继续保持两个包共用同一套运行时变量配置，但在打开不同侧滑前设置对应的 `source_app`。

## 5. 准备 `panelDetailParams`

`panelDetailParams` 是日志侧滑必传参数，类型定义如下：

```ts
interface PanelDetailParams {
  bk_biz_id: number;
  incident_id: number;
  incident_task_id: number;
  drawer_type: 'log';
  detail_ref: Record<string, unknown> | string;
}
```

本项目测试参数示例：

```ts
const logTablePanelDetailParams: PanelDetailParams = {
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
};
```

`detail_ref` 由业务场景决定，组件不会修改其内容，会原样传递给 `panel_detail`。正式接入时应使用真实故障分析上下文，不要复用测试用的故障 ID。

## 6. 渲染 `LogTableSlider`

Vue 模板中的最小接入方式：

```vue
<LogTableSlider
  v-if="isLogTableShow"
  :is-show="isLogTableShow"
  :panel-detail-params="logTablePanelDetailParams"
  :runtime-config="monitorSliderRuntimeConfig"
  title="日志详情"
  @close="isLogTableShow = false"
/>
```

打开侧滑前设置运行时变量：

```ts
function openLogTable() {
  configureMonitorRuntime('log', logTablePanelDetailParams.bk_biz_id);
  isLogTableShow.value = true;
}
```

组件关闭时只需要把 `isLogTableShow` 设置为 `false`。组件内部会取消未完成请求并清理当前请求上下文。

## 7. Vite 开发代理

包内请求使用相对路径，本地开发必须由 `bkms-ui` 转发到监控后端。当前 `vite.config.mts` 已配置以下前缀：

```ts
const options = {
  target: env.BK_MONITOR,
  changeOrigin: true,
  secure: false,
  headers: {
    referer: env.BK_MONITOR,
    origin: env.BK_MONITOR,
    host: new URL(env.BK_MONITOR).host,
    Cookie: env.BK_MONITOR_DEV_COOKIE,
    'X-CSRFToken': env.BK_MONITOR_DEV_CSRF,
  },
};

const monitorProxy = Object.fromEntries(
  ['/apm', '/rest', '/api', '/alert', '/fta', '/query-api', '/apm_log_forward'].map(prefix => [prefix, options]),
);
```

日志表格实际使用的接口如下：

| 接口 | 方法 | 作用 |
| --- | --- | --- |
| `/rest/v2/incident/panel_detail/` | `POST` | 获取日志字段和当前页日志 |
| `/apm_log_forward/bklog/api/v1/search/index_set/{id}/fields/` | `GET` | 非聚类样本场景获取日志字段 |
| `/rest/v1/user_config/` | `GET` | 读取列配置 |
| `/rest/v1/user_config/` | `POST` | 首次保存列配置 |
| `/rest/v1/user_config/{id}/` | `PATCH` | 更新列配置 |

本地环境至少需要配置：

```dotenv
BK_MONITOR=https://your-bkmonitor.example.com
BK_MONITOR_DEV_COOKIE=...
BK_MONITOR_DEV_CSRF=...
```

Cookie 和 CSRF 信息应从已登录监控平台的浏览器请求中获取，不要提交到代码仓库。

## 8. 请求和响应约定

组件打开或滚动加载时会调用：

```text
POST /rest/v2/incident/panel_detail/
```

请求参数包含：

```json
{
  "bk_biz_id": 2,
  "incident_id": 500898,
  "incident_task_id": 133687,
  "drawer_type": "log",
  "detail_ref": {},
  "page": 1,
  "page_size": 30,
  "sort_list": []
}
```

监控 API 外层响应需要包含 `result` 和 `data`，日志侧滑实际消费 `data.payload`：

```json
{
  "result": true,
  "data": {
    "payload": {
      "drawer_type": "log",
      "log_scope": "cluster_samples",
      "fields": [
        {
          "field_name": "dtEventTimeStamp",
          "query_alias": "时间",
          "field_type": "date"
        },
        {
          "field_name": "log",
          "query_alias": "日志内容",
          "field_type": "text"
        }
      ],
      "display_fields": ["dtEventTimeStamp", "log"],
      "capabilities": {
        "column_config": true,
        "sort": true
      },
      "list": [],
      "total": 0,
      "query_config": {
        "total": 0
      }
    }
  }
}
```

其中：

- `fields` 描述可展示字段；
- `display_fields` 描述默认展示字段；
- `list` 是当前页日志；
- `total` 或 `query_config.total` 用于判断是否还有下一页；
- `capabilities.column_config` 控制列配置能力；
- `capabilities.sort` 控制排序能力；
- 空数据时使用 `list: []`、`total: 0`，组件会展示内置空状态。

日志表格固定每页 `30` 条，消费方不能通过 `panelDetailParams` 修改分页大小。

## 9. 开发环境验证

当前应用页面提供“测试日志表格”按钮，入口位于 `src/pages/application/application.vue`。点击后会使用 `monitor-slider-config.ts` 中的测试参数打开 `LogTableSlider`，请求仍然通过本地 Vite proxy 转发到监控后端。

验证正常数据时，重点观察：

- 侧滑是否正常打开；
- `panel_detail` 是否返回字段和日志列表；
- 滚动到底部后是否请求下一页；
- 列配置是否读写 `user_config`；
- 关闭侧滑后请求是否取消。

验证空状态时，让后端返回 `list: []` 和 `total: 0`，或者在开发环境临时增加 Vite middleware Mock。Mock 必须返回完整的监控 API 外层结构（`result`、`data`、`data.payload`），否则组件会将响应识别为请求失败。

## 10. 常见问题

### 10.1 请求出现 `/undefined/rest/...`

检查 `window.site_url` 和 `window.__BK_WEWEB_DATA__.host`，尤其注意不要把字符串 `"undefined"` 写入全局变量。正确的本地开发值应类似：

```ts
window.site_url = '/';
window.__BK_WEWEB_DATA__ = { host: '' };
```

修改后需要重启 Vite，确保旧的依赖预构建缓存没有继续生效。

### 10.2 `panel_detail` 返回 404

按以下顺序检查：

1. 当前请求是否发到 `bkms-ui` 的开发端口；
2. `vite.config.mts` 是否包含 `/rest` 代理；
3. `BK_MONITOR` 是否为完整的 `http` 或 `https` 地址；
4. 是否重启了 Vite；
5. 浏览器 Network 中请求路径是否为 `/rest/v2/incident/panel_detail/`。

### 10.3 返回 401 或 403

- `401`：检查监控平台登录态和 `BK_MONITOR_DEV_COOKIE`；
- `403`：检查 `BK_MONITOR_DEV_CSRF` 和 `X-CSRFToken`；
- 组件在 401 时会使用 `window.bk_paas_host` 作为登录跳转地址。

### 10.4 列配置业务不正确

确认以下两个值一致：

```ts
window.cc_biz_id === panelDetailParams.bk_biz_id
```

`user_config` 请求不会从每次调用参数中自动读取业务 ID，而是依赖 `window.cc_biz_id`。

### 10.5 滚动到底没有继续加载

确认：

- 使用的是 `LogTableSlider`，没有绕过侧滑组件直接使用内部表格；
- 返回的 `total` 大于当前已加载条数；
- 下一页请求仍然返回 `list`；
- 侧滑容器确实产生了可滚动区域；
- 请求没有被旧侧滑关闭逻辑取消。

### 10.6 国际化文案显示成 key

如果消费方需要完整的包内国际化能力，需要将包导出的 `i18nMessages` 合并到项目自己的 `vue-i18n` 实例，并调用 `setupPackageI18n`。当前项目按需加载测试组件时应确保应用已经安装自己的 i18n 实例。
