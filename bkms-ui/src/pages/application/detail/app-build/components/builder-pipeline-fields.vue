<!--
 - TencentBlueKing is pleased to support the open source community by making
 - 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 - Copyright (C) Tencent. All rights reserved.
 - Licensed under the MIT License (the "License"); you may not use this file except
 - in compliance with the License. You may obtain a copy of the License at
 -
 -  http://opensource.org/licenses/MIT
 -
 - Unless required by applicable law or agreed to in writing, software distributed under
 - the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 - either express or implied. See the License for the specific language governing permissions and
 - limitations under the License.
 -
 - We undertake not to change the open source license (MIT license) applicable
 - to the current version of the project delivered to anyone in the future.
-->

<template>
  <Form.FormItem
    :label="$t('流水线')"
    property="pipelineBuildConfig.pipelineID"
    required
  >
    <PipelineSelector
      v-model="builderData.pipelineBuildConfig!.pipelineID"
      :workspace="spaceStore.currentSpace"
    />
    <div class="text-[12px] bkms-text-secondary">
      {{ $t('需要保证流水线会将构建的镜像推送到当前空间的镜像仓库下') }}
      <Button
        text
        theme="primary"
        @click="handleViewGuide"
      >
        {{ $t('查看操作指引') }}
        <Share class="ml-[6px]" />
      </Button>
    </div>
  </Form.FormItem>
  <Form.FormItem
    v-if="activePipelineID && validParams.length"
    :label="$t('流水线参数配置')"
  >
    <div class="bkms-bg-page rounded-bkms-card px-[24px] pt-[16px]">
      <PipelineParamsForm
        ref="pipelineParamsRef"
        :params="validParams"
      />
    </div>
  </Form.FormItem>
  <BkmsException
    v-else
    v-bkloading="{ loading: paramsStatus === 'loading' }"
    :description="pipelineHint"
    scene="part"
    type="empty"
  />
  <TagConfigForm
    v-model="tagConfig"
    :label="$t('推荐版本号')"
    property="pipelineBuildConfig.tagConfig"
  />
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';

  import { Button, Form } from 'bkui-vue';
  import { Share } from 'bkui-vue/lib/icon';
  import { DOC_LINKS } from '~/common/const';
  import TagConfigForm from '~/components/tag-config-form.vue';
  import PipelineParamsForm from '~/pages/application/components/pipeline-params-form.vue';
  import { useSpaceStore } from '~/stores/space';

  import { usePipelineParams } from './use-builder-form';

  import type { BuilderData } from './builder-form';
  import type { TagConfigOutputObj } from '~/@types/v1/app';

  const props = defineProps<{
    active: boolean;
    /** 打开侧栏时已保存的流水线配置，只有选中同一条流水线时才回填参数 */
    initialConfig?: BuilderData['pipelineBuildConfig'];
    isShow?: boolean;
  }>();
  const builderData = defineModel<BuilderData>('builderData', { required: true });
  const tagConfig = defineModel<null | TagConfigOutputObj>('tagConfig');

  const spaceStore = useSpaceStore();
  const pipelineParamsRef = ref<InstanceType<typeof PipelineParamsForm> | null>(null);
  const activePipelineID = computed(() =>
    props.isShow && props.active ? builderData.value.pipelineBuildConfig?.pipelineID : undefined,
  );
  const { paramsBusy, paramsStatus, pipelineHint, saveParams, validParams } = usePipelineParams({
    activePipelineID,
    pipelineParamsRef,
    savedParams: pipelineID =>
      props.initialConfig?.pipelineID === pipelineID ? props.initialConfig.params : undefined,
  });

  function handleViewGuide() {
    const docUrl = `${import.meta.env.BK_DOC_URL}${DOC_LINKS.PIPELINE_BUILD_GUIDE}`;
    window.open(docUrl, '_blank');
  }

  defineExpose({ paramsBusy, saveParams });
</script>
