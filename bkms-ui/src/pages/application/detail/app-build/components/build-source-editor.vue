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
    :title="props.title || $t('编辑构建来源')"
    :width="960"
    @closed="handleClose"
  >
    <div
      class="px-[24px] pt-[16px] pb-[8px]"
      :inert="props.saving"
    >
      <Form
        ref="formRef"
        form-type="vertical"
        :model="builderData"
      >
        <Form.FormItem
          :class="sourceNotice ? '!mb-[16px]' : ''"
          :label="$t('来源')"
          required
        >
          <Button.ButtonGroup class="flex items-center w-full">
            <Button
              v-if="!sourceProviders.unavailable || currentBuilderType === 'codeRepository'"
              class="flex-1"
              :selected="currentBuilderType === 'codeRepository'"
              @click="handleTypeClick('codeRepository')"
              >{{ $t('源码仓库') }}</Button
            >
            <Button
              class="flex-1"
              :selected="currentBuilderType === 'pipeline'"
              @click="handleTypeClick('pipeline')"
              >{{ $t('流水线') }}</Button
            >
            <Button
              class="flex-1"
              :selected="currentBuilderType === 'imageRegistry'"
              @click="handleTypeClick('imageRegistry')"
              >{{ $t('镜像仓库') }}</Button
            >
          </Button.ButtonGroup>
        </Form.FormItem>
        <Alert
          v-if="sourceNotice"
          class="mb-[16px]"
          :theme="currentBuilderType === 'codeRepository' ? 'info' : 'warning'"
        >
          {{ sourceNotice }}
        </Alert>
        <template v-if="currentBuilderType === 'codeRepository' && builderData.repoBuildConfig">
          <GitRepositoryForm
            ref="gitRepositoryRef"
            :baseline="initialGitRepository"
            :config="builderData.repoBuildConfig"
            is-edit-mode
            :workspace="spaceStore.currentSpace"
          />
          <SourceBranchCheck
            v-if="branchCheckAlias"
            :key="branchCheckAlias"
            ref="branchCheckRef"
            v-model:session="branchSession"
            :configs="branchCheckConfigs"
            :repo-alias="branchCheckAlias"
          />
        </template>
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
          :original-name="originalImageName"
          :original-username="originalImageUsername"
          prefix="imageBuildConfig"
        />
      </Form>
    </div>
    <template #footer>
      <div class="flex items-center">
        <span v-bk-tooltips="{ content: branchBlockReason, disabled: !branchBlockReason }">
          <Button
            class="min-w-[88px]"
            :disabled="saveDisabled"
            :loading="busy"
            theme="primary"
            @click="handleSave"
          >
            {{ $t('保存') }}
          </Button>
        </span>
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

  import { Alert, Button, Form, Sideslider } from 'bkui-vue';
  import { cloneDeep } from 'lodash-es';
  import {
    type GitRepositoryConfig,
    resolveGitRepositoryProvider,
    serializeGitRepository,
  } from '~/composables/use-git-repository-credentials';
  import useLeaveConfirm from '~/composables/use-leave-confirm';
  import GitRepositoryForm from '~/pages/application/components/git-repository-form.vue';
  import ImageRegistryConfigForm from '~/pages/application/components/image-registry-config-form.vue';
  import { createImageBuildConfig } from '~/pages/application/image-build-config';
  import { useSourceProvidersStore } from '~/stores/source-providers';
  import { useSpaceStore } from '~/stores/space';

  import { createDefaultRepoConfig, DEFAULT_PIPELINE_CONFIG } from './builder-form';
  import BuilderPipelineFields from './builder-pipeline-fields.vue';
  import SourceBranchCheck from './source-branch-check.vue';

  import type { BuilderData, BuilderType, RepoBuildConfig, SourceBranchSession } from './builder-form';
  import type { TagConfigOutputObj } from '~/@types/v1/app';
  import type { BuildConfigProfile } from '~/api/modules/build-configs';

  interface IProps {
    codeSourceNotice?: string;
    /** 已有构建配置，切换代码库时逐份校验默认分支 */
    configs?: BuildConfigProfile[];
    /** 保存源码仓库时会新建默认配置，需要选择默认分支 */
    createsDefaultConfig?: boolean;
    imageSourceNotice?: string;
    pipelineSourceNotice?: string;
    /** 父组件正在提交保存请求 */
    saving?: boolean;
    title?: string;
    type: BuilderType;
  }

  const isShow = defineModel<boolean>('isShow');
  const builderData = defineModel<BuilderData>('builderData', { required: true });
  const props = defineProps<IProps>();
  const emit = defineEmits<{ confirm: [branches?: Record<string, string>] }>();

  const spaceStore = useSpaceStore();
  const sourceProviders = useSourceProvidersStore();
  const { confirmBox, forceCleanDirtyTag, withPausedWatch } = useLeaveConfirm(builderData);

  const currentBuilderType = ref<BuilderType>('codeRepository');
  const tagConfig = ref<null | TagConfigOutputObj>(null);
  const formRef = ref();
  const gitRepositoryRef = ref<InstanceType<typeof GitRepositoryForm> | null>(null);
  const pipelineFieldsRef = ref<InstanceType<typeof BuilderPipelineFields> | null>(null);
  const initialGitRepository = ref<GitRepositoryConfig>();
  const initialPipelineConfig = ref<BuilderData['pipelineBuildConfig']>(null);
  const originalImageName = ref('');
  const originalImageUsername = ref('');
  const repoBuildConfigCache = ref<null | RepoBuildConfig>(null);
  const pipelineBuildConfigCache = ref<BuilderData['pipelineBuildConfig']>(null);
  const imageBuildConfigCache = ref<BuilderData['imageBuildConfig']>(null);
  const tagConfigCache = ref<Record<BuilderType, null | TagConfigOutputObj>>({
    codeRepository: null,
    imageRegistry: null,
    pipeline: null,
  });

  // 校验时仍需聚焦错误字段，仅在请求发出后锁定表单
  const validating = ref(false);
  const busy = computed(() => validating.value || props.saving);

  const sourceNotice = computed(() => {
    if (currentBuilderType.value === 'pipeline') return props.pipelineSourceNotice || '';
    if (currentBuilderType.value === 'imageRegistry') return props.imageSourceNotice || '';
    return props.codeSourceNotice || '';
  });
  const branchCheckRef = ref<InstanceType<typeof SourceBranchCheck> | null>(null);
  /** 侧滑打开期间按代码库缓存分支校验状态，切换来源后返回时沿用。 */
  const branchSessions = ref<Record<string, SourceBranchSession>>({});
  /** 首次配置代码库或从其他来源切入时没有可沿用的分支，改为直接选择默认分支。 */
  const branchCheckConfigs = computed(() =>
    props.createsDefaultConfig || !initialGitRepository.value ? [] : props.configs || [],
  );
  /** 切换到新的蓝盾代码库时校验默认分支。 */
  const branchCheckAlias = computed(() => {
    const repo = builderData.value.repoBuildConfig;
    if (!isShow.value || currentBuilderType.value !== 'codeRepository' || !repo?.repoURL || !repo.repoAlias) return '';
    if (!props.createsDefaultConfig && !props.configs?.length) return '';
    if (resolveGitRepositoryProvider(repo.type, sourceProviders.providers)?.spec !== 'bkci_git') return '';
    const initial = initialGitRepository.value;
    const initialProvider = initial && resolveGitRepositoryProvider(initial.type, sourceProviders.providers);
    if (initial?.repoURL === repo.repoURL && initialProvider?.spec === 'bkci_git') return '';
    return repo.repoAlias;
  });
  const branchSession = computed<SourceBranchSession>({
    get: () => branchSessions.value[branchCheckAlias.value] || { replacements: {} },
    set: session => {
      branchSessions.value[branchCheckAlias.value] = session;
    },
  });
  const branchBlockReason = computed(() => (branchCheckAlias.value && branchCheckRef.value?.blockReason) || '');
  const saveDisabled = computed(
    () =>
      (currentBuilderType.value === 'pipeline' && !!pipelineFieldsRef.value?.paramsBusy) || !!branchBlockReason.value,
  );

  function cacheCurrentTypeData(type: BuilderType) {
    if (type === 'codeRepository') {
      if (builderData.value.repoBuildConfig) delete builderData.value.repoBuildConfig.password;
      repoBuildConfigCache.value = builderData.value.repoBuildConfig
        ? cloneDeep(builderData.value.repoBuildConfig)
        : null;
    } else if (type === 'pipeline') {
      pipelineBuildConfigCache.value = cloneDeep(builderData.value.pipelineBuildConfig);
    } else {
      // 切回镜像仓库时保留已选凭证模式和普通字段，密码不进入缓存。
      imageBuildConfigCache.value = createImageBuildConfig(builderData.value.imageBuildConfig ?? undefined);
    }
    tagConfigCache.value[type] = cloneDeep(tagConfig.value);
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
    const formValid = await formRef.value.validate().catch(() => false);
    if (!formValid || !isShow.value) return;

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

    if (currentBuilderType.value === 'codeRepository') {
      if (!(await gitRepositoryRef.value?.ensureReady())) return;
      if (!isShow.value) return;
      const branches = branchCheckAlias.value ? branchCheckRef.value?.validate() : {};
      if (!branches) return;
      forceCleanDirtyTag(() => {
        builderData.value.sourceType = 'codeRepository';
        if (builderData.value.repoBuildConfig) {
          builderData.value.repoBuildConfig = serializeGitRepository(
            builderData.value.repoBuildConfig,
            sourceProviders.providers,
            gitRepositoryRef.value?.username,
          );
        }
        builderData.value.pipelineBuildConfig = null;
        builderData.value.imageBuildConfig = null;
        builderData.value.tagConfig = tagConfig.value;
        emit('confirm', branches);
      });
      return;
    }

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
  }

  /** 保存过程中不允许手动切换来源。 */
  function handleTypeClick(type: BuilderType) {
    if (!busy.value) toggleBuilderType(type);
  }

  function init() {
    currentBuilderType.value = props.type;
    branchSessions.value = {};
    repoBuildConfigCache.value = null;
    pipelineBuildConfigCache.value = null;
    initialPipelineConfig.value = null;
    imageBuildConfigCache.value = null;
    tagConfigCache.value = { codeRepository: null, imageRegistry: null, pipeline: null };
    originalImageName.value = builderData.value.imageBuildConfig?.name || '';
    originalImageUsername.value = builderData.value.imageBuildConfig?.username || '';
    initialGitRepository.value =
      props.type === 'codeRepository' && builderData.value.repoBuildConfig?.repoURL
        ? cloneDeep(builderData.value.repoBuildConfig)
        : undefined;

    if (props.type === 'pipeline') {
      if (!builderData.value.pipelineBuildConfig) {
        builderData.value.pipelineBuildConfig = cloneDeep(DEFAULT_PIPELINE_CONFIG);
      }
      pipelineBuildConfigCache.value = cloneDeep(builderData.value.pipelineBuildConfig);
      initialPipelineConfig.value = cloneDeep(builderData.value.pipelineBuildConfig);
    } else if (props.type === 'imageRegistry') {
      if (!builderData.value.imageBuildConfig) {
        builderData.value.imageBuildConfig = createImageBuildConfig();
      }
      imageBuildConfigCache.value = cloneDeep(builderData.value.imageBuildConfig);
    } else {
      if (!builderData.value.repoBuildConfig) {
        builderData.value.repoBuildConfig = createDefaultRepoConfig();
      }
      repoBuildConfigCache.value = cloneDeep(builderData.value.repoBuildConfig) ?? null;
    }

    tagConfig.value = builderData.value?.tagConfig || null;
    tagConfigCache.value[props.type] = cloneDeep(tagConfig.value);
  }

  function restoreTargetTypeData(type: BuilderType) {
    if (type === 'pipeline') {
      builderData.value.pipelineBuildConfig = pipelineBuildConfigCache.value
        ? cloneDeep(pipelineBuildConfigCache.value)
        : cloneDeep(DEFAULT_PIPELINE_CONFIG);
      builderData.value.repoBuildConfig = null;
      builderData.value.imageBuildConfig = null;
    } else if (type === 'imageRegistry') {
      builderData.value.imageBuildConfig = imageBuildConfigCache.value
        ? cloneDeep(imageBuildConfigCache.value)
        : createImageBuildConfig();
      builderData.value.repoBuildConfig = null;
      builderData.value.pipelineBuildConfig = null;
    } else {
      builderData.value.repoBuildConfig = repoBuildConfigCache.value
        ? cloneDeep(repoBuildConfigCache.value)
        : createDefaultRepoConfig();
      builderData.value.pipelineBuildConfig = null;
      builderData.value.imageBuildConfig = null;
    }
    tagConfig.value = tagConfigCache.value[type] ?? null;
  }

  function toggleBuilderType(type: BuilderType) {
    if (type === currentBuilderType.value) return;
    cacheCurrentTypeData(currentBuilderType.value);
    restoreTargetTypeData(type);
    currentBuilderType.value = type;
  }

  watch(isShow, val => {
    if (val) {
      init();
    } else {
      if (builderData.value.repoBuildConfig) delete builderData.value.repoBuildConfig.password;
      if (builderData.value.imageBuildConfig) delete builderData.value.imageBuildConfig.password;
      repoBuildConfigCache.value = null;
      imageBuildConfigCache.value = null;
      gitRepositoryRef.value?.invalidate();
    }
    forceCleanDirtyTag();
  });

  // 代码源列表可能晚于侧栏就绪，不能让不可用的源码表单占据当前选项
  watch([isShow, () => sourceProviders.unavailable], ([open, unavailable]) => {
    if (open && unavailable && currentBuilderType.value === 'codeRepository') {
      withPausedWatch(() => toggleBuilderType('imageRegistry'));
    }
  });
</script>

<style lang="postcss" scoped>
  /* 最后一项自带 24px 底边距，内容区再留 8px。不超屏时合计 32px；超屏后底栏吸底，组件会清掉这里的外边距。 */
  :deep(.bk-sideslider-footer) {
    margin-top: 0;
  }
</style>
