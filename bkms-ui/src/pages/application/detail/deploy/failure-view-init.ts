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

import { setupFailureViewWindowGlobals } from '~/pages/application/detail/deploy/failure-view-runtime';

/**
 * 包内 axios 在模块加载时固化 baseURL，必须在 import 前补齐 window 契约。
 * 业务组件请从此文件引入，不要直接 import '@blueking/monitor-failure-view'。
 */
setupFailureViewWindowGlobals();

export {
  AlarmCenterDetail,
  ENABLE_ALARM_DETAIL_KEY,
  FailureAlertPanel,
  INCIDENT_ID_KEY,
  useIncidentAlarmDetail,
  useIncidentProvider,
} from '@blueking/monitor-failure-view';
