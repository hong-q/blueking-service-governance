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

/** 构建管理页 Tab 标识，与 URL query activeTab 同源。 */
export const BUILD_TAB_NAMES = {
  records: 'records',
  configs: 'configs',
} as const;

export type BuildTabName = (typeof BUILD_TAB_NAMES)[keyof typeof BUILD_TAB_NAMES];

/** 跳转到构建配置 Tab 时可携带的一次性 URL query，值为 edit 时直接打开单份配置的侧滑，使用后从 URL 移除。 */
export const BUILD_CONFIG_ACTION_QUERY = 'configAction';

/** 判断跳转标记是否要求落到构建配置 Tab。 */
export function isPendingBuilderSource(source: null | string): source is 'codeRepository' | 'imageRegistry' {
  return source === 'codeRepository' || source === 'imageRegistry';
}
