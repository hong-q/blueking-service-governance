/*
 * TencentBlueKing is pleased to support the open source community by making
 * 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 * Copyright (C) Tencent. All rights reserved.
 * Licensed under the MIT License (the "License"); you may not use this file except
 * in compliance with the License. You may obtain a copy of the License at
 *
 *  http://opensource.org/licenses/MIT
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * We undertake not to change the open source license (MIT license) applicable
 * to the current version of the project delivered to anyone in the future.
 */

import { computed, defineAsyncComponent, ref } from 'vue';

interface MonitorSliderRuntimeConfig {
  bizId?: number;
  monitorUrl?: string;
  paasHost?: string;
}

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
  space_list?: Array<{ [key: string]: unknown; space_id: string; space_name: string }>;
  user_name?: string;
  username?: string;
}

const monitorTestBizId = 2;
const traceTestAppName = 'bkop';
const traceTestTraceId = '9928adf0c4e0915042e477111abf51f5';
const spanTestId = '4f2e4e6bf5e37f20';

const monitorWindow = window as MonitorRuntimeWindow;

const getRuntimeValue = (value: string | undefined, fallback: string) => {
  const normalizedValue = value?.trim();
  return normalizedValue && !['null', 'undefined'].includes(normalizedValue) ? normalizedValue : fallback;
};

// trace-slider 会把 bk_monitor_url 直接与 hash 拼接；补齐监控平台入口所需的业务查询参数。
// 最新包用 window.bk_monitor_url 是否有值区分消费方环境，空地址时回退到当前站点，保证主机/容器 Tab 仍按消费方逻辑取数。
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

const createMonitorSliderRuntimeConfig = (bkBizId: number): MonitorSliderRuntimeConfig => {
  const monitorHost = getRuntimeValue(import.meta.env.BK_MONITOR, '');
  return {
    bizId: bkBizId,
    monitorUrl: buildMonitorUrl(monitorHost, bkBizId),
    paasHost: monitorHost,
  };
};

const configureMonitorRuntime = (
  sourceApp: MonitorRuntimeWindow['source_app'],
  bkBizId = monitorTestBizId,
): MonitorRuntimeWindow => {
  const siteUrl = getRuntimeValue(import.meta.env.BK_SITE_URL, '/');
  const monitorHost = getRuntimeValue(import.meta.env.BK_MONITOR, '');
  const webData = monitorWindow.__BK_WEWEB_DATA__;

  monitorWindow.site_url = siteUrl;
  monitorWindow.bk_url = siteUrl;
  monitorWindow.AJAX_URL_PREFIX = '/apm_log_forward/bklog/api/v1';
  monitorWindow.__BK_WEWEB_DATA__ = {
    ...(webData && typeof webData === 'object' ? webData : {}),
    host: '',
  };
  monitorWindow.bk_biz_id = bkBizId;
  monitorWindow.cc_biz_id = bkBizId;
  monitorWindow.bk_paas_host = monitorHost;
  monitorWindow.bk_monitor_url = buildMonitorUrl(monitorHost, bkBizId);
  monitorWindow.csrf_cookie_name = 'bkmonitor_csrftoken';
  monitorWindow.source_app = sourceApp;
  monitorWindow.username = 'admin';
  monitorWindow.user_name = 'admin';

  return monitorWindow;
};

const configureTraceRuntime = (bkBizId: number) => {
  const runtime = configureMonitorRuntime('trace', bkBizId);
  runtime.space_list = [
    {
      bk_biz_id: bkBizId,
      id: bkBizId,
      name: '测试业务',
      space_id: String(bkBizId),
      space_name: '测试业务',
      time_zone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    },
  ];
  return runtime;
};

// 侧滑组件按需加载，避免未打开侧滑时执行包内初始化。
const LogTableSlider = defineAsyncComponent(() =>
  import('@blueking/monitor-slider/log-table').then(mod => mod.LogTableSlider),
);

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

// @blueking/monitor-slider/log-table 测试：新版组件直接请求 panel_detail。
const logTablePanelDetailParams = {
  bk_biz_id: monitorTestBizId,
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

// @blueking/monitor-slider/trace-slider 测试：替换为有 APM 数据的应用名、ID 和业务 ID。
const spanTestDetails = {
  appName: traceTestAppName,
  spanId: spanTestId,
};

export const useMonitorSliders = () => {
  const isMonitorSliderTestEnabled = import.meta.env.DEV;
  const isLogTableShow = ref(false);
  const isTraceSliderShow = ref(false);
  const isSpanDetailsShow = ref(false);
  const monitorSliderRuntimeBizId = ref(monitorTestBizId);
  const monitorSliderRuntimeConfig = computed(() => createMonitorSliderRuntimeConfig(monitorSliderRuntimeBizId.value));

  const openLogTableTest = () => {
    monitorSliderRuntimeBizId.value = logTablePanelDetailParams.bk_biz_id;
    configureMonitorRuntime('log', logTablePanelDetailParams.bk_biz_id);
    isLogTableShow.value = true;
  };

  const openTraceSliderTest = () => {
    monitorSliderRuntimeBizId.value = monitorTestBizId;
    configureTraceRuntime(monitorTestBizId);
    isTraceSliderShow.value = true;
  };

  const openSpanDetailsTest = () => {
    monitorSliderRuntimeBizId.value = monitorTestBizId;
    configureTraceRuntime(monitorTestBizId);
    isSpanDetailsShow.value = true;
  };

  return {
    isLogTableShow,
    isMonitorSliderTestEnabled,
    isSpanDetailsShow,
    isTraceSliderShow,
    LogTableSlider,
    logTablePanelDetailParams,
    monitorSliderRuntimeConfig,
    openLogTableTest,
    openSpanDetailsTest,
    openTraceSliderTest,
    SpanSlider,
    spanTestDetails,
    TraceSlider,
    traceTestAppName,
    traceTestBizId: monitorTestBizId,
    traceTestTraceId,
  };
};
