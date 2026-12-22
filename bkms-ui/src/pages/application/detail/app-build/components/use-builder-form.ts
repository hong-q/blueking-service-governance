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

import { type ComputedRef, type Ref, computed, nextTick, ref, watch } from 'vue';

import { useI18n } from 'vue-i18n';
import { BkintegrationsBkciService } from '~/api/modules/v1';
import { useSpaceStore } from '~/stores/space';

import type { BkCIPipelineVariableOutput } from '~/@types/v1/bkintegrations-bkci';
import type PipelineParamsForm from '~/pages/application/components/pipeline-params-form.vue';

/**
 * 只加载当前侧栏选中的流水线参数。
 * 切换流水线或关闭侧栏会作废旧请求，加载失败时禁止提交空参数。
 */
export function usePipelineParams(options: {
  activePipelineID: ComputedRef<string | undefined> | Ref<string | undefined>;
  pipelineParamsRef: Ref<InstanceType<typeof PipelineParamsForm> | null>;
  /** 指定流水线已保存的参数，没有时由表单使用默认值 */
  savedParams: (pipelineID: string) => Record<string, string> | undefined;
}) {
  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const params = ref<BkCIPipelineVariableOutput[]>([]);
  const validParams = computed(() =>
    params.value.filter((item): item is BkCIPipelineVariableOutput & { id: string } => !!item.id),
  );
  const paramsStatus = ref<'error' | 'idle' | 'loading'>('idle');
  let loadedPipelineID: string | undefined;
  const pipelineHint = computed(() => {
    if (!options.activePipelineID.value) return t('请先选择流水线');
    return paramsStatus.value === 'error' ? t('加载失败') : t('流水线无参数配置');
  });
  const paramsBusy = computed(() => paramsStatus.value !== 'idle');

  async function saveParams() {
    if (!options.pipelineParamsRef.value) return {};
    const { valid, data } = await options.pipelineParamsRef.value.save();
    if (!valid) return null;
    return data;
  }

  watch(
    options.activePipelineID,
    async (pipelineID, _, onCleanup) => {
      if (!pipelineID) return;

      let stale = false;
      onCleanup(() => {
        stale = true;
        paramsStatus.value = 'idle';
        if (!options.activePipelineID.value) {
          loadedPipelineID = undefined;
          params.value = [];
        }
      });

      if (loadedPipelineID !== pipelineID) {
        loadedPipelineID = undefined;
        params.value = [];
        paramsStatus.value = 'loading';
        const result = await BkintegrationsBkciService.getBkCIPipelineVariables({
          workspaceID: spaceStore.currentSpace,
          pipelineID,
        }).catch(() => null);
        if (stale) return;

        paramsStatus.value = result ? 'idle' : 'error';
        if (!result) return;
        loadedPipelineID = pipelineID;
        params.value = result;
      }

      await nextTick();
      if (!stale) options.pipelineParamsRef.value?.setData(options.savedParams(pipelineID) ?? {});
    },
    { immediate: true },
  );

  return {
    paramsBusy,
    paramsStatus,
    pipelineHint,
    saveParams,
    validParams,
  };
}
