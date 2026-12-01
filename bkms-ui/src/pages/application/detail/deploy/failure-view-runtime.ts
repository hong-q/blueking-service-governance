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

/** @blueking/monitor-failure-view 运行时 window 全局变量补齐 */
export interface FailureViewWindowOptions {
  /** 蓝鲸监控业务 ID */
  bizId?: number | string;
  /** 当前登录用户名 */
  username?: string;
}

/** 挂载 failure-view 包依赖的 window 全局变量（幂等，可重复调用） */
export function setupFailureViewWindowGlobals(options: FailureViewWindowOptions = {}): void {
  const w = window as unknown as Record<string, unknown>;
  const { bizId, username } = options;

  /**
   * 包内 axios baseURL = (__BK_WEWEB_DATA__.host || '') + site_url，在模块 import 时固化。
   * 必须为 '/' 才能让请求落在 localhost/rest/...，由 vite 反代到监控环境；
   * 若 site_url 为空字符串，会相对当前路由拼路径，导致 404/401。
   */
  w.site_url = '/';

  // 避免 host 被拼成监控域名从而跨域直连
  const weweb = w.__BK_WEWEB_DATA__;
  if (weweb && typeof weweb === 'object') {
    (weweb as Record<string, unknown>).host = '';
  }

  w.source_app = w.source_app ?? 'trace';
  w.csrf_cookie_name = w.csrf_cookie_name ?? 'bkmonitor_csrftoken';
  w.bk_paas_host = w.bk_paas_host ?? import.meta.env.BK_LOGIN_URL ?? '';
  w.enable_create_chat_group = w.enable_create_chat_group ?? false;
  w.graph_watermark = w.graph_watermark ?? false;
  w.bk_log_search_url = w.bk_log_search_url ?? import.meta.env.BK_MONITOR ?? '';

  if (bizId !== undefined && bizId !== '') {
    const normalizedBizId = Number(bizId);
    w.bk_biz_id = Number.isFinite(normalizedBizId) ? normalizedBizId : bizId;
    w.cc_biz_id = w.bk_biz_id;
  }

  if (username) {
    w.username = username;
    w.user_name = username;
  }

  // 开发环境可在 .env.development 注入监控 Cookie，供 vite 反代携带
  if (import.meta.env.BK_MONITOR_DEV_CSRF) {
    w.csrf_token = import.meta.env.BK_MONITOR_DEV_CSRF;
  }
}

/** alert_v2 图表接口占位实现，避免组件初始化阶段因 $api 缺失报错 */
export async function alertGraphQueryStub(): Promise<{ metrics: []; query_config?: undefined; series: [] }> {
  return { series: [], metrics: [] };
}

/** alert_v2 告警事件散点占位实现 */
export async function alertEventTsStub(): Promise<{ metrics: []; series: [] }> {
  return { series: [], metrics: [] };
}
