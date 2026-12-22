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
  <div class="build-config-detail grid grid-cols-2 gap-[12px] gap-y-2">
    <FieldItem
      v-if="!hideSource"
      :class="builderType !== 'codeRepository' ? 'col-span-2' : ''"
      :container-height="20"
      :field-value="$t('来源')"
      :value="
        builderType === 'pipeline' ? $t('流水线') : builderType === 'imageRegistry' ? $t('镜像仓库') : $t('源码仓库')
      "
      value-color="var(--bkms-neutral-1)"
    />
    <template v-if="builderType === 'codeRepository'">
      <FieldItem
        v-if="!hideSource"
        :container-height="20"
        :empty-placeholder="isBareGit ? $t('未填写') : '--'"
        :field-value="$t('代码库')"
        :value="config?.repoBuildConfig?.repoURL"
        value-color="var(--bkms-neutral-1)"
        value-max-width="100%"
      />
      <!-- 公开仓库没有账号，留空即可 -->
      <FieldItem
        v-if="isBareGit"
        :container-height="20"
        empty-placeholder=""
        :field-value="$t('仓库账号')"
        :value="savedRepository?.hasCredential ? savedRepository.username : undefined"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        :container-height="20"
        :field-value="$t('默认分支')"
        :value="getFieldValue('repoBuildConfig.defaultBranch')"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        :container-height="20"
        :field-value="$t('构建目录')"
        :value="getFieldValue('repoBuildConfig.sourceDir')"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        :container-height="20"
        :field-value="$t('构建方式')"
        :value="isPlatformBuild ? $t('平台通用构建') : $t('使用仓库 Dockerfile')"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        :container-height="20"
        :field-value="$t('推荐版本号')"
        :value="tagConfigDisplayText"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        v-if="!isPlatformBuild"
        :container-height="20"
        :field-value="$t('Dockerfile 路径')"
        :value="getFieldValue('repoBuildConfig.dockerfile')"
        value-color="var(--bkms-neutral-1)"
        value-max-width="100%"
      />
      <template v-else>
        <FieldItem
          v-if="showBuilderImage"
          :container-height="20"
          :field-value="$t('构建镜像')"
          :value="getFieldValue('repoBuildConfig.platformBuildConfig.builderImage')"
          value-color="var(--bkms-neutral-1)"
          value-max-width="100%"
        />
        <FieldItem
          :container-height="20"
          :field-value="$t('运行镜像')"
          :value="getFieldValue('repoBuildConfig.platformBuildConfig.runnerImage')"
          value-color="var(--bkms-neutral-1)"
          value-max-width="100%"
        />
        <FieldItem
          :container-height="20"
          :field-value="$t('产物目录')"
          :value="artifactDirText"
          value-color="var(--bkms-neutral-1)"
          value-max-width="100%"
        />
        <FieldItem
          :class="['col-span-2 !items-start', { 'my-[4px]': commandSections.length }]"
          container-height="unset"
          :field-value="$t('高级命令')"
        >
          <template #value>
            <span v-if="!commandSections.length">--</span>
            <div
              v-else
              class="flex flex-col gap-0 flex-1 border rounded-bkms-base"
            >
              <ToggleCard
                v-for="section in commandSections"
                :key="section.label"
                class="rounded-bkms-tag overflow-hidden"
                content-class="px-[38px] py-[8px] mt-0 border-t"
                header-class="!hover:bg-bkms-neutral-6 border-b bkms-line-light"
                normal-bg-color="var(--bkms-bg-page)"
                :radius="false"
                type="normal"
              >
                <template #icon>
                  <i class="bkms-icon bkms-icon-angle-right font-bold"></i>
                </template>
                <template #title>
                  <div class="flex items-center gap-[8px] ml-[10px]">
                    <span>{{ section.label }}</span>
                    <Tag :theme="section.builderStage ? 'info' : 'success'">
                      {{ section.builderStage ? $t('builder 阶段') : $t('runner 阶段') }}
                    </Tag>
                  </div>
                </template>
                <pre
                  class="m-0 text-[12px] font-mono leading-[22px] bkms-text-body whitespace-pre-wrap"
                  v-text="section.content"
                ></pre>
              </ToggleCard>
            </div>
          </template>
        </FieldItem>
      </template>
      <FieldItem
        class="!items-start"
        :container-height="isEmpty(dockerBuildArgs) ? 20 : 'auto'"
        :field-value="$t('构建参数')"
        value-color="var(--bkms-neutral-1)"
      >
        <template #value>
          <div v-if="isEmpty(dockerBuildArgs)">--</div>
          <div
            v-else
            class="flex flex-wrap gap-[4px]"
          >
            <Tag
              v-for="(v, k) in dockerBuildArgs"
              :key="`${k}+${v}`"
              class="max-w-[200px]"
            >
              <OverflowTitle type="tips">{{ `${k} = ${v}` }}</OverflowTitle>
            </Tag>
          </div>
        </template>
      </FieldItem>
    </template>
    <template v-else-if="builderType === 'pipeline'">
      <FieldItem
        :container-height="20"
        :field-value="$t('流水线库')"
        :value="getFieldValue('pipelineBuildConfig.pipelineID')"
        value-color="var(--bkms-neutral-1)"
      />
      <FieldItem
        :container-height="20"
        :field-value="$t('流水线参数配置')"
      >
        <template #value>
          <Button
            text
            theme="primary"
            @click="emit('view')"
            >{{ $t('查看配置') }}</Button
          >
        </template>
      </FieldItem>
      <FieldItem
        :container-height="20"
        :field-value="$t('推荐版本号')"
        :value="tagConfigDisplayText"
        value-color="var(--bkms-neutral-1)"
      />
    </template>
    <template v-else-if="builderType === 'imageRegistry'">
      <FieldItem
        :container-height="20"
        :field-value="$t('镜像仓库地址')"
      >
        <template #value>
          <span
            class="min-w-0 truncate text-[12px] bkms-text-title"
            :title="imageConfig.name"
          >
            {{ imageConfig.name || '--' }}
          </span>
          <Button
            v-if="imageConfig.name"
            class="ml-[6px] shrink-0"
            text
            :title="$t('复制')"
            @click="copyText(imageConfig.name)"
          >
            <Copy class="hover:bkms-text-brand" />
          </Button>
        </template>
      </FieldItem>
      <FieldItem
        :container-height="20"
        :field-value="$t('镜像凭证')"
        :value="imageConfig.credential"
        value-color="var(--bkms-neutral-1)"
        value-max-width="100%"
      />
      <FieldItem
        v-if="imageConfig.username"
        :container-height="20"
        :field-value="$t('仓库账号')"
        :value="imageConfig.username"
        value-color="var(--bkms-neutral-1)"
      />
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  import { Button, OverflowTitle, Tag } from 'bkui-vue';
  import { Copy } from 'bkui-vue/lib/icon';
  import { get, isEmpty } from 'lodash-es';
  import { useI18n } from 'vue-i18n';
  import { BuildConfigOutputObj } from '~/@types/v1/app';
  import { copyText } from '~/common/util';
  import FieldItem from '~/components/field-item.vue';
  import ToggleCard from '~/components/toggle-card.vue';
  import { isPlatformBuilderImageRequired } from '~/composables/use-app-runtime';
  import { resolveGitRepositoryProvider, useSavedGitRepository } from '~/composables/use-git-repository-credentials';
  import { formatArtifactDirDisplay } from '~/composables/use-platform-build';
  import { getTagConfigDisplayText } from '~/composables/use-tag-config';
  import { getImageRegistryDisplay } from '~/pages/application/image-build-config';
  import { useAppDetail } from '~/stores/app-detail';
  import { useSourceProvidersStore } from '~/stores/source-providers';

  const props = defineProps<{ config?: BuildConfigOutputObj; hideSource?: boolean }>();
  const emit = defineEmits<{ view: [] }>();

  const { t } = useI18n();
  const appDetailStore = useAppDetail();
  const sourceProviders = useSourceProvidersStore();

  const builderType = computed(() => {
    if (props.config?.sourceType === 'pipeline') return 'pipeline';
    if (props.config?.sourceType === 'imageRegistry') return 'imageRegistry';
    return 'codeRepository';
  });
  /** 仅在展示来源时取仓库信息，隐藏来源的列表展开行不需要查询仓库账号。 */
  const gitConfig = computed(() =>
    !props.hideSource && builderType.value === 'codeRepository' ? props.config?.repoBuildConfig : undefined,
  );
  const isBareGit = computed(
    () =>
      !!gitConfig.value &&
      resolveGitRepositoryProvider(gitConfig.value.type, sourceProviders.providers)?.spec === 'bare_git',
  );
  const { repository: savedRepository } = useSavedGitRepository(
    () => appDetailStore.appDetail?.workspaceID,
    () => gitConfig.value,
  );
  const isPlatformBuild = computed(() => props.config?.repoBuildConfig?.imageBuildMode === 'platform');
  const requiresBuilderImage = computed(() => isPlatformBuilderImageRequired(appDetailStore.runtime));
  const showBuilderImage = computed(
    () => requiresBuilderImage.value || !!props.config?.repoBuildConfig?.platformBuildConfig?.builderImage,
  );
  const imageConfig = computed(() => getImageRegistryDisplay(props.config?.imageBuildConfig, t));
  const dockerBuildArgs = computed(() => props.config?.repoBuildConfig?.dockerBuildArgs || {});
  const tagConfigDisplayText = computed(() => getTagConfigDisplayText(props.config?.tagConfig, t));
  const artifactDirText = computed(() =>
    formatArtifactDirDisplay(
      t,
      props.config?.repoBuildConfig?.platformBuildConfig?.artifactDir,
      // 应用详情缺少语言时用运行时语言兜底，避免 Python 应用显示成 Go 的默认目录
      appDetailStore.appDetail?.language || appDetailStore.runtime?.language,
    ),
  );

  const commandSections = computed(() => {
    const platform = props.config?.repoBuildConfig?.platformBuildConfig;
    const commands = platform?.commands || {};
    const join = (lines?: string[]) => (isEmpty(lines) ? '' : (lines as string[]).join('\n'));
    return [
      { label: t('编译前置命令'), builderStage: requiresBuilderImage.value, content: join(commands.preBuild) },
      { label: t('编译命令'), builderStage: requiresBuilderImage.value, content: join(commands.build) },
      {
        label: t('打包额外文件'),
        builderStage: false,
        content: requiresBuilderImage.value ? join(platform?.extraFiles) : '',
      },
      { label: t('运行环境命令'), builderStage: false, content: join(commands.runtimeEnv) },
      { label: t('镜像入口命令'), builderStage: false, content: commands.start || '' },
    ].filter(section => section.content);
  });

  function getFieldValue(key: string): string {
    return get(props.config, key) || '--';
  }
</script>

<style lang="postcss" scoped>
  /* 值的 max-width 是 100%，加上左侧字段名会撑出所在列；允许收缩后由 OverflowTitle 省略并悬停看全文 */
  .build-config-detail :deep(.position-relative) {
    min-width: 0;
  }

  .build-config-detail :deep(.bk-tag-info:not(:hover)) {
    background-color: var(--bkms-brand-7);
  }
</style>
