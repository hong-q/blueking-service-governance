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

declare module '@blueking/monitor-slider/log-table' {
  import type { Component, Plugin } from 'vue';

  export interface MonitorSliderRuntimeConfig {
    bizId?: number;
    monitorUrl?: string;
    paasHost?: string;
  }

  export interface ILogField {
    field_alias?: string;
    field_name?: string;
    field_type?: string;
    id: string;
    name: string;
    type?: string;
  }

  export interface ILogTableResult {
    list: Array<Record<string, unknown>>;
    total?: number;
  }

  export interface PanelDetailParams {
    bk_biz_id: number;
    detail_ref: Record<string, unknown> | string;
    drawer_type: 'log';
    incident_id: number;
    incident_task_id: number;
  }

  // eslint-disable-next-line @typescript-eslint/naming-convention
  export const LogTableSlider: Component;
  // eslint-disable-next-line @typescript-eslint/naming-convention
  export const TableFieldSetting: Component;
  export const directives: Plugin;
  export const i18nMessages: {
    enUS: Record<string, string>;
    zhCN: Record<string, string>;
  };
  export function setupPackageI18n(consumerI18n: { global: unknown }): void;
}
