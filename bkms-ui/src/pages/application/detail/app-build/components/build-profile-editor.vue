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
  <Sideslider
    v-model:is-show="isShow"
    :before-close="handleBeforeClose"
    :title="displaySubtitle ? undefined : props.title || $t('编辑构建配置')"
    :width="960"
    @closed="handleClose"
  >
    <template
      v-if="displaySubtitle"
      #header
    >
      <DividerHeader>
        <template #title>
          <span class="text-[16px]">{{ props.title || $t('编辑构建配置') }}</span>
        </template>
        <OverflowTitle type="tips">{{ displaySubtitle }}</OverflowTitle>
      </DividerHeader>
    </template>
    <div
      v-if="isShow"
      class="px-[24px] pt-[16px] pb-[8px]"
      :inert="props.saving"
    >
      <Form
        ref="formRef"
        form-type="vertical"
        :model="builderData"
        :rules="rules"
      >
        <Form.FormItem
          v-if="props.showName"
          :label="$t('配置名称')"
          property="name"
          required
        >
          <Input
            v-model.trim="builderData.name"
            class="w-full"
            :maxlength="BUILD_CONFIG_NAME_MAX_LENGTH"
            :placeholder="$t('如 gpu-onnx、triton 探索，执行构建时按名称选择')"
            show-word-limit
          />
        </Form.FormItem>
        <BuilderRepoFields
          v-if="currentBuilderType === 'codeRepository' && builderData.repoBuildConfig"
          ref="repoFieldsRef"
          v-model:builder-data="builderData"
          v-model:tag-config="tagConfig"
          :app-name="props.appName"
          :language="props.language"
          @clear-artifact-dir="handleArtifactDirClear"
          @init-complete="forceCleanDirtyTag"
        />
        <BuilderPipelineFields
          v-else-if="currentBuilderType === 'pipeline' && builderData.pipelineBuildConfig"
          ref="pipelineFieldsRef"
          v-model:builder-data="builderData"
          v-model:tag-config="tagConfig"
          active
          :initial-config="initialPipelineConfig"
          :is-show="isShow"
        />
        <ImageRegistryConfigForm
          v-else-if="currentBuilderType === 'imageRegistry' && builderData.imageBuildConfig"
          v-model="builderData.imageBuildConfig"
          editing
          :original-name="props.originalImageName"
          :original-username="props.originalImageUsername"
          prefix="imageBuildConfig"
        />
      </Form>
    </div>
    <template #footer>
      <div class="flex items-center">
        <Button
          class="min-w-[88px]"
          :disabled="saveDisabled"
          :loading="busy"
          theme="primary"
          @click="handleSave"
        >
          {{ $t('保存') }}
        </Button>
        <Button
          class="min-w-[88px] ml-[8px]"
          @click="handleClose"
        >
          {{ $t('取消') }}
        </Button>
      </div>
    </template>
  </Sideslider>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue';

  import { Button, Form, Input, OverflowTitle, Sideslider } from 'bkui-vue';
  import { cloneDeep } from 'lodash-es';
  import { useI18n } from 'vue-i18n';
  import { BUILD_CONFIG_NAME_MAX_LENGTH } from '~/api/modules/build-configs';
  import DividerHeader from '~/components/divider-header.vue';
  import { isPlatformBuilderImageRequired, isRuntimeModSupported } from '~/composables/use-app-runtime';
  import useLeaveConfirm from '~/composables/use-leave-confirm';
  import { createArtifactDirRules, createPlatformBuildConfig } from '~/composables/use-platform-build';
  import ImageRegistryConfigForm from '~/pages/application/components/image-registry-config-form.vue';
  import { createImageBuildConfig } from '~/pages/application/image-build-config';
  import { useAppDetail } from '~/stores/app-detail';

  import { ensureRepoBuildFields, sanitizeRepoBuildConfig, trimArtifactDir } from './builder-form';
  import BuilderPipelineFields from './builder-pipeline-fields.vue';
  import BuilderRepoFields from './builder-repo-fields.vue';

  import type { BuilderData, BuilderType } from './builder-form';
  import type { TagConfigOutputObj } from '~/@types/v1/app';

  interface IProps {
    appName?: string;
    existingNames?: string[];
    language?: string;
    originalImageName?: string;
    originalImageUsername?: string;
    /** 父组件正在提交保存请求 */
    saving?: boolean;
    showName?: boolean;
    subtitle?: string;
    title?: string;
    type: BuilderType;
  }

  const isShow = defineModel<boolean>('isShow');
  const builderData = defineModel<BuilderData>('builderData', { required: true });
  const props = defineProps<IProps>();
  const emit = defineEmits(['confirm']);

  const { t } = useI18n();
  const appDetailStore = useAppDetail();
  const platformBuildSupported = computed(() => isRuntimeModSupported(appDetailStore.runtime, 'platformBuild'));
  const requiresBuilderImage = computed(() => isPlatformBuilderImageRequired(appDetailStore.runtime));
  const { confirmBox, forceCleanDirtyTag } = useLeaveConfirm(builderData);

  /** 只有代码仓库支持多份配置，需要用配置名区分；其他来源仅一份，不展示副标题 */
  const displaySubtitle = computed(() => (props.type === 'codeRepository' ? props.subtitle : ''));

  const currentBuilderType = ref<BuilderType>('codeRepository');
  const tagConfig = ref<null | TagConfigOutputObj>(null);
  const initialPipelineConfig = ref<BuilderData['pipelineBuildConfig']>(null);
  const formRef = ref();
  const pipelineFieldsRef = ref<InstanceType<typeof BuilderPipelineFields> | null>(null);
  const repoFieldsRef = ref<InstanceType<typeof BuilderRepoFields> | null>(null);

  // 校验时仍需聚焦错误字段，仅在请求发出后锁定表单
  const validating = ref(false);
  const busy = computed(() => validating.value || props.saving);

  const rules = computed(() => ({
    name: [
      {
        message: t('配置名称不能为空'),
        trigger: 'blur',
        validator: (value: string) => !props.showName || !!value,
      },
      {
        message: t('已有同名配置，请换一个名称'),
        trigger: 'change',
        validator: (value: string) => !props.showName || !props.existingNames?.includes(value),
      },
    ],
    'repoBuildConfig.sourceDir': [
      {
        message: t('构建目录不能以 / 开头'),
        trigger: 'blur',
        validator: (value: string) => !value || !value.startsWith('/'),
      },
    ],
    'repoBuildConfig.platformBuildConfig.artifactDir': createArtifactDirRules(t),
  }));

  const saveDisabled = computed(() => {
    if (currentBuilderType.value === 'pipeline') return !!pipelineFieldsRef.value?.paramsBusy;
    return (
      currentBuilderType.value === 'codeRepository' &&
      builderData.value.repoBuildConfig?.imageBuildMode === 'platform' &&
      (!platformBuildSupported.value || !!repoFieldsRef.value?.registryBusy)
    );
  });

  watch(
    () => builderData.value?.repoBuildConfig?.imageBuildMode,
    newVal => {
      if (!builderData.value?.repoBuildConfig) return;
      if (newVal === 'platform') {
        builderData.value.repoBuildConfig.dockerfile = '';
      } else if (newVal === 'repositoryDockerfile') {
        builderData.value.repoBuildConfig.platformBuildConfig = createPlatformBuildConfig();
      }
    },
  );

  function handleArtifactDirClear() {
    formRef.value?.clearValidate?.('repoBuildConfig.platformBuildConfig.artifactDir');
  }

  function handleBeforeClose() {
    if (busy.value) return false;
    return confirmBox();
  }

  async function handleClose() {
    if (await handleBeforeClose()) {
      isShow.value = false;
    }
  }

  async function handleSave() {
    if (busy.value || saveDisabled.value) return;
    validating.value = true;
    try {
      await handleSubmit();
      // confirm 在 nextTick 里发出，等父组件进入保存状态后再结束校验状态，中间不留空档
      await nextTick();
    } finally {
      validating.value = false;
    }
  }

  /** 校验并整理表单，通过后通知父组件保存。 */
  async function handleSubmit() {
    trimArtifactDir(builderData.value.repoBuildConfig);
    const formValid = await formRef.value.validate().catch(() => false);
    if (!formValid) return;

    if (currentBuilderType.value === 'imageRegistry') {
      forceCleanDirtyTag(() => {
        builderData.value.sourceType = 'imageRegistry';
        builderData.value.repoBuildConfig = null;
        builderData.value.pipelineBuildConfig = null;
        builderData.value.tagConfig = null;
        emit('confirm');
      });
      return;
    }

    if (currentBuilderType.value === 'pipeline') {
      const params = await pipelineFieldsRef.value?.saveParams();
      if (params == null) return;
      forceCleanDirtyTag(() => {
        builderData.value.sourceType = 'pipeline';
        if (builderData.value.pipelineBuildConfig) {
          builderData.value.pipelineBuildConfig.params = params ?? {};
        }
        builderData.value.repoBuildConfig = null;
        builderData.value.imageBuildConfig = null;
        builderData.value.tagConfig = tagConfig.value;
        emit('confirm');
      });
      return;
    }

    forceCleanDirtyTag(() => {
      builderData.value.sourceType = 'codeRepository';
      builderData.value.pipelineBuildConfig = null;
      builderData.value.imageBuildConfig = null;
      if (builderData.value.repoBuildConfig) {
        builderData.value.repoBuildConfig = sanitizeRepoBuildConfig(
          builderData.value.repoBuildConfig,
          requiresBuilderImage.value,
        );
      }
      builderData.value.tagConfig = tagConfig.value;
      emit('confirm');
    });
  }

  function init() {
    currentBuilderType.value = props.type;
    if (props.type === 'codeRepository') {
      if (builderData.value.repoBuildConfig) ensureRepoBuildFields(builderData.value.repoBuildConfig);
    } else if (props.type === 'imageRegistry') {
      if (!builderData.value.imageBuildConfig) {
        builderData.value.imageBuildConfig = createImageBuildConfig();
      }
    } else {
      if (!builderData.value.pipelineBuildConfig) {
        builderData.value.pipelineBuildConfig = { pipelineID: '', params: {} };
      }
      initialPipelineConfig.value = cloneDeep(builderData.value.pipelineBuildConfig);
    }
    tagConfig.value = builderData.value?.tagConfig || null;
  }

  watch(isShow, val => {
    if (val) {
      init();
      nextTick(() => formRef.value?.clearValidate());
    } else if (builderData.value.imageBuildConfig) {
      delete builderData.value.imageBuildConfig.password;
    }
    forceCleanDirtyTag();
  });
</script>

<style lang="postcss" scoped>
  /* 最后一项自带 24px 底边距，内容区再留 8px。不超屏时合计 32px；超屏后底栏吸底，组件会清掉这里的外边距。 */
  :deep(.bk-sideslider-footer) {
    margin-top: 0;
  }
</style>
