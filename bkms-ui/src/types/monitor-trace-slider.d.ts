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

declare module '@blueking/monitor-slider/trace-slider' {
  import type { Component, Plugin } from 'vue';

  export interface MonitorSliderRuntimeConfig {
    bizId?: number;
    monitorUrl?: string;
    paasHost?: string;
  }

  export const NESTED_SPAN_DETAILS_SLIDER_WIDTH: string;
  export const NESTED_SPAN_DETAILS_Z_INDEX_GAP: number;
  export const SPAN_DETAILS_SLIDER_WIDTH: string;
  export const SPAN_DETAILS_Z_INDEX: number;
  export const TRACE_SLIDER_Z_INDEX: number;
  // eslint-disable-next-line @typescript-eslint/naming-convention
  export const SpanSlider: Component;
  // eslint-disable-next-line @typescript-eslint/naming-convention
  export const TraceSlider: Component;
  export const directives: Plugin;
  export const i18nMessages: {
    enUS: Record<string, string>;
    zhCN: Record<string, string>;
  };

  export function setApmEbpfEnabled(enabled: boolean): void;
  export function setApmProfilingEnabled(enabled: boolean): void;
  export function setMonitorUrl(url: string): void;
  export function setPaasHost(url: string): void;
  export function setupPackageI18n(consumerI18n: { global: unknown }): void;
}
