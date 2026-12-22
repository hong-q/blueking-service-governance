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

import { onBeforeUnmount, onMounted } from 'vue';

/** 嵌套 Popover 内下拉失焦 hook 的入参 */
export type NestedPopoverSelectBlurOptions = {
  /** 判断事件目标是否仍属于本控件（触发器或下拉面板） */
  containsTarget: (target: Node | null) => boolean;
  /** 点到本控件外时收起下拉并让控件失焦 */
  dismiss: () => void;
};

/**
 * 嵌套 Popover 会截住 clickoutside。
 * 在 document 上听 mousedown：点到本控件外时收起并失焦，调用方不必再绑 mousedown。
 */
export function useNestedPopoverSelectBlur(options: NestedPopoverSelectBlurOptions) {
  /** 弹层内点击到本控件外时，主动收起并失焦 */
  function dismissOnOutsideMouseDown(event: MouseEvent) {
    if (options.containsTarget(event.target as Node | null)) return;
    options.dismiss();
  }

  onMounted(() => {
    document.addEventListener('mousedown', dismissOnOutsideMouseDown);
  });

  onBeforeUnmount(() => {
    document.removeEventListener('mousedown', dismissOnOutsideMouseDown);
  });
}
