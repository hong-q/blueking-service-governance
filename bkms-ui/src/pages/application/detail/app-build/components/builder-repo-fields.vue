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
    class="flex-none"
    :label="$t('默认分支')"
    property="repoBuildConfig.defaultBranch"
    required
  >
    <Input v-model.trim="builderData.repoBuildConfig!.defaultBranch" />
  </Form.FormItem>
  <Form.FormItem
    :label="$t('构建目录')"
    property="repoBuildConfig.sourceDir"
  >
    <Input v-model.trim="builderData.repoBuildConfig!.sourceDir" />
  </Form.FormItem>
  <Form.FormItem
    :label="$t('构建方式')"
    property="repoBuildConfig.imageBuildMode"
    required
  >
    <CardRadio
      v-model="builderData.repoBuildConfig!.imageBuildMode"
      :options="buildTypeOptions"
    />
  </Form.FormItem>
  <template v-if="builderData.repoBuildConfig!.imageBuildMode === 'repositoryDockerfile'">
    <Form.FormItem
      :label="$t('Dockerfile 路径')"
      property="repoBuildConfig.dockerfile"
    >
      <Input v-model.trim="builderData.repoBuildConfig!.dockerfile" />
    </Form.FormItem>
  </template>
  <template v-else-if="platformBuildSupported && builderData.repoBuildConfig!.imageBuildMode === 'platform'">
    <!-- 仓库查询失败时不初始化选择器，避免把已保存的自定义镜像当成平台镜像。 -->
    <Form.FormItem
      v-if="requiresBuilderImage"
      :label="$t('构建镜像')"
      required
    >
      <div
        v-if="registryState.failed"
        class="bkms-text-body"
      >
        {{ builderData.repoBuildConfig!.platformBuildConfig!.builderImage || '--' }}
      </div>
      <div
        v-else
        v-bkloading="{ loading: repoInfoLoading, size: 'small' }"
      >
        <ImageModeSelect
          v-model="builderData.repoBuildConfig!.platformBuildConfig!.builderImage"
          :language="effectiveLanguage"
          :repo-info="workspaceRepoInfo"
          :repo-info-loading="repoInfoLoading"
          type="builder"
          validate-prefix="repoBuildConfig"
          @init-complete="emit('init-complete')"
        />
      </div>
    </Form.FormItem>
    <Form.FormItem
      :label="$t('运行镜像')"
      required
    >
      <template v-if="registryState.failed">
        <div class="bkms-text-body">
          {{ builderData.repoBuildConfig!.platformBuildConfig!.runnerImage || '--' }}
        </div>
        <WorkspaceRegistryStatus
          failed
          @retry="registryState.retry"
        />
      </template>
      <div
        v-else
        v-bkloading="{ loading: repoInfoLoading, size: 'small' }"
      >
        <ImageModeSelect
          v-model="builderData.repoBuildConfig!.platformBuildConfig!.runnerImage"
          :language="effectiveLanguage"
          :peer-image-value="requiresBuilderImage ? builderData.repoBuildConfig!.platformBuildConfig!.builderImage : ''"
          :repo-info="workspaceRepoInfo"
          :repo-info-loading="repoInfoLoading"
          type="runner"
          validate-prefix="repoBuildConfig"
          @init-complete="emit('init-complete')"
        />
      </div>
    </Form.FormItem>
    <Form.FormItem
      :label="$t('产物目录')"
      property="repoBuildConfig.platformBuildConfig.artifactDir"
    >
      <Input
        v-model="builderData.repoBuildConfig!.platformBuildConfig!.artifactDir"
        clearable
        :placeholder="artifactDirPlaceholder"
        @blur="trimArtifactDir(builderData.repoBuildConfig)"
        @clear="emit('clear-artifact-dir')"
      />
    </Form.FormItem>
    <Form.FormItem
      class="!block"
      :label="$t('高级命令')"
    >
      <ToggleCard
        class="bkms-bg-card rounded-bkms-card border-[1px] bkms-line-light"
        content-class="p-[16px]"
        :model-value="false"
        type="normal"
      >
        <template #title>
          <span class="font-bold mx-[8px]">{{ $t('高级构建命令') }}</span>
          <span>{{ $t('可选，补充或覆盖平台默认的构建步骤') }}</span>
        </template>
        <div class="mb-[24px] last:mb-0">
          <div class="flex items-center gap-[8px] mb-[8px]">
            <span class="text-[14px] bkms-text-title">{{ $t('编译前置命令') }}</span>
            <Tag :theme="requiresBuilderImage ? 'info' : 'success'">{{
              requiresBuilderImage ? $t('builder 阶段') : $t('runner 阶段')
            }}</Tag>
          </div>
          <Input
            v-model="preBuildText"
            :placeholder="preBuildPlaceholder"
            :rows="4"
            type="textarea"
          />
        </div>
        <div class="mb-[24px] last:mb-0">
          <div class="flex items-center gap-[8px] mb-[8px]">
            <span class="text-[14px] bkms-text-title">{{ $t('编译命令') }}</span>
            <Tag :theme="requiresBuilderImage ? 'info' : 'success'">{{
              requiresBuilderImage ? $t('builder 阶段') : $t('runner 阶段')
            }}</Tag>
          </div>
          <Input
            v-model="buildText"
            :placeholder="buildPlaceholder"
            :rows="4"
            type="textarea"
          />
          <BuildOutputHint
            :app-name="props.appName"
            class="mt-[16px]"
            :requires-builder-image="requiresBuilderImage"
          />
        </div>
        <div
          v-if="requiresBuilderImage"
          class="mb-[24px] last:mb-0"
        >
          <div class="flex items-center gap-[8px] mb-[8px]">
            <span class="text-[14px] bkms-text-title">{{ $t('打包额外文件') }}</span>
            <Tag theme="success">{{ $t('runner 阶段') }}</Tag>
          </div>
          <Input
            v-model="extraFilesText"
            :placeholder="extraFilesPlaceholderText"
            :rows="4"
            type="textarea"
          />
          <p class="mt-[4px] leading-[20px] text-bkms-navy-5">
            {{
              $t(
                '文件会按相对路径打包到运行镜像的 /app 目录，例如 data/privatekey.pem 打包后为 /app/data/privatekey.pem。',
              )
            }}
          </p>
        </div>
        <div class="mb-[24px] last:mb-0">
          <div class="flex items-center gap-[8px] mb-[8px]">
            <span class="text-[14px] bkms-text-title">{{ $t('运行环境命令') }}</span>
            <Tag theme="success">{{ $t('runner 阶段') }}</Tag>
          </div>
          <Input
            v-model="runtimeEnvText"
            :placeholder="$t('配置运行镜像环境，如 apk add --no-cache ca-certificates')"
            :rows="4"
            type="textarea"
          />
        </div>
        <div class="mb-[24px] last:mb-0">
          <div class="flex items-center gap-[8px] mb-[8px]">
            <span class="text-[14px] bkms-text-title">{{ $t('镜像入口命令') }}</span>
            <Tag theme="success">{{ $t('runner 阶段') }}</Tag>
          </div>
          <Input
            v-model.trim="builderData.repoBuildConfig!.platformBuildConfig!.commands!.start"
            :placeholder="startPlaceholder"
            :rows="4"
            type="textarea"
          />
          <p class="mt-[4px] leading-[20px] text-bkms-navy-5">
            {{ $t('写入镜像的默认启动方式（ENTRYPOINT），构建时固化到镜像中。部署时可被「运行命令」覆盖') }}
          </p>
        </div>
      </ToggleCard>
    </Form.FormItem>
  </template>
  <Form.FormItem
    :label="$t('构建参数')"
    property="repoBuildConfig.dockerBuildArgs"
  >
    <GoBuildArgs
      v-model="builderData.repoBuildConfig!.dockerBuildArgs"
      :language="props.language"
    />
  </Form.FormItem>
  <TagConfigForm
    v-model="tagConfig"
    :label="$t('推荐版本号')"
    property="repoBuildConfig.tagConfig"
  />
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  import { Form, Input, Tag } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import CardRadio, { type CardRadioOption } from '~/components/card-radio.vue';
  import TagConfigForm from '~/components/tag-config-form.vue';
  import ToggleCard from '~/components/toggle-card.vue';
  import { isPlatformBuilderImageRequired, isRuntimeModSupported } from '~/composables/use-app-runtime';
  import {
    getBuildCommandPlaceholder,
    getDefaultArtifactDir,
    getPreBuildCommandPlaceholder,
    getStartCommandPlaceholder,
  } from '~/composables/use-platform-build';
  import { useWorkspaceRegistry } from '~/composables/use-workspace-registry';
  import BuildOutputHint from '~/pages/application/components/build-output-hint.vue';
  import GoBuildArgs from '~/pages/application/components/go-build-args.vue';
  import ImageModeSelect from '~/pages/application/components/image-mode-select.vue';
  import WorkspaceRegistryStatus from '~/pages/application/components/workspace-registry-status.vue';
  import { useAppDetail } from '~/stores/app-detail';
  import { useSpaceStore } from '~/stores/space';

  import { extraFilesPlaceholder, parseCommandLines, trimArtifactDir } from './builder-form';

  import type { BuilderData } from './builder-form';
  import type { TagConfigOutputObj } from '~/@types/v1/app';

  const props = defineProps<{
    appName?: string;
    language?: string;
  }>();
  const emit = defineEmits<{ 'clear-artifact-dir': []; 'init-complete': [] }>();
  const builderData = defineModel<BuilderData>('builderData', { required: true });
  const tagConfig = defineModel<null | TagConfigOutputObj>('tagConfig');

  const { t } = useI18n();
  const appDetailStore = useAppDetail();
  const spaceStore = useSpaceStore();
  // 侧栏每次打开都会重新挂载本组件，在这里查询可保证选择器初始化前已进入加载态。
  const { registryState, repoInfoLoading, workspaceRepoInfo } = useWorkspaceRegistry(() => spaceStore.currentSpace);
  /** 空间仓库未就绪时选择器没有初始化，不能保存平台构建配置。 */
  const registryBusy = computed(() => registryState.failed || registryState.loading);
  const platformBuildSupported = computed(() => isRuntimeModSupported(appDetailStore.runtime, 'platformBuild'));
  const requiresBuilderImage = computed(() => isPlatformBuilderImageRequired(appDetailStore.runtime));
  const effectiveLanguage = computed(() => props.language || appDetailStore.runtime?.language || '');
  const artifactDirPlaceholder = computed(() => getDefaultArtifactDir(effectiveLanguage.value));
  const preBuildPlaceholder = computed(() => getPreBuildCommandPlaceholder(t, requiresBuilderImage.value));
  const buildPlaceholder = computed(() => getBuildCommandPlaceholder(t, effectiveLanguage.value, props.appName));
  const startPlaceholder = computed(() => getStartCommandPlaceholder(t, requiresBuilderImage.value));
  const extraFilesPlaceholderText = computed(() => extraFilesPlaceholder(t));
  const buildTypeOptions = computed<CardRadioOption[]>(() => [
    {
      value: 'platform',
      label: t('平台通用构建'),
      description: t('无需编写和维护 Dockerfile，平台按标准框架自动完成构建。可按需在「高级命令」补充构建步骤。'),
      disabled: !platformBuildSupported.value,
      disabledTip: t('当前应用不支持平台通用构建'),
    },
    {
      value: 'repositoryDockerfile',
      label: t('使用仓库 Dockerfile'),
      description: t(
        '完全使用代码仓库中你自己维护的 Dockerfile 构建，平台不介入生成，构建过程以仓库内的 Dockerfile 为准。',
      ),
    },
  ]);

  const preBuildText = computed({
    get: () => builderData.value.repoBuildConfig?.platformBuildConfig?.commands?.preBuild?.join('\n') ?? '',
    set: val => {
      if (builderData.value.repoBuildConfig?.platformBuildConfig?.commands) {
        builderData.value.repoBuildConfig.platformBuildConfig.commands.preBuild = parseCommandLines(val);
      }
    },
  });
  const buildText = computed({
    get: () => builderData.value.repoBuildConfig?.platformBuildConfig?.commands?.build?.join('\n') ?? '',
    set: val => {
      if (builderData.value.repoBuildConfig?.platformBuildConfig?.commands) {
        builderData.value.repoBuildConfig.platformBuildConfig.commands.build = parseCommandLines(val);
      }
    },
  });
  const runtimeEnvText = computed({
    get: () => builderData.value.repoBuildConfig?.platformBuildConfig?.commands?.runtimeEnv?.join('\n') ?? '',
    set: val => {
      if (builderData.value.repoBuildConfig?.platformBuildConfig?.commands) {
        builderData.value.repoBuildConfig.platformBuildConfig.commands.runtimeEnv = parseCommandLines(val);
      }
    },
  });
  const extraFilesText = computed({
    get: () => builderData.value.repoBuildConfig?.platformBuildConfig?.extraFiles?.join('\n') ?? '',
    set: val => {
      if (builderData.value.repoBuildConfig?.platformBuildConfig) {
        builderData.value.repoBuildConfig.platformBuildConfig.extraFiles = parseCommandLines(val);
      }
    },
  });

  defineExpose({ registryBusy });
</script>
