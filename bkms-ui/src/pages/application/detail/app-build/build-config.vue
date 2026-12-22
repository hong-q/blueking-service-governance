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
  <!-- 卡片不收缩，内容超出视口时由当前容器纵向滚动 -->
  <div class="flex h-full min-h-0 flex-col gap-[16px] overflow-auto p-[16px]">
    <Skeleton
      :full-height="false"
      :loading="!loaded"
      theme="gray"
    >
      <template #loading>
        <div class="flex flex-col gap-[16px]">
          <div class="overflow-hidden rounded-bkms-base shadow-[0_2px_4px_0_var(--bkms-shadow-card)]">
            <Layout.shape
              :height="32"
              width="100%"
            />
            <div class="grid grid-cols-2 gap-[12px] gap-y-2 p-[16px] pl-[60px] bkms-bg-card">
              <Layout.formItem />
              <Layout.formItem />
            </div>
          </div>
          <div class="overflow-hidden rounded-bkms-base shadow-[0_2px_4px_0_var(--bkms-shadow-card)]">
            <Layout.shape
              :height="32"
              width="100%"
            />
            <div
              v-if="sharedSourceType === 'codeRepository'"
              class="p-[16px] bkms-bg-card"
              data-testid="build-config-skeleton-table"
            >
              <FlexRow class="mb-[12px]">
                <template #left>
                  <Layout.shape
                    :height="32"
                    :width="88"
                  />
                </template>
                <template #right>
                  <Layout.shape
                    :height="32"
                    :width="520"
                  />
                </template>
              </FlexRow>
              <Layout.table />
            </div>
            <div
              v-else
              class="grid grid-cols-2 gap-[12px] gap-y-2 p-[16px] pl-[60px] bkms-bg-card"
              data-testid="build-config-skeleton-detail"
            >
              <Layout.formItem />
              <Layout.formItem />
              <Layout.formItem v-if="sharedSourceType === 'pipeline'" />
            </div>
          </div>
        </div>
      </template>
      <div class="flex flex-col gap-[16px]">
        <BkmsContent
          class="info-title shrink-0 shadow-[0_2px_4px_0_var(--bkms-shadow-card)]"
          show-edit-icon
          :title="$t('构建来源')"
          @edit="openSourceEditor"
        >
          <div class="grid grid-cols-2 gap-[12px] gap-y-2 p-[16px] pl-[60px] bkms-bg-card">
            <FieldItem
              :container-height="20"
              :field-value="$t('来源')"
              :value="sourceLabel"
              value-color="var(--bkms-neutral-1)"
            />
            <FieldItem
              v-if="sharedSourceType === 'codeRepository'"
              :container-height="20"
              :field-value="$t('代码库')"
              value-color="var(--bkms-neutral-1)"
            >
              <template #value>
                <div
                  v-if="sharedRepoURL"
                  class="flex items-center gap-[6px] min-w-0 text-[12px] bkms-text-title"
                >
                  <OverflowTitle
                    class="min-w-0"
                    type="tips"
                  >
                    {{ sharedRepoURL }}
                  </OverflowTitle>
                  <Copy
                    class="cursor-pointer bkms-text-secondary hover:bkms-text-brand shrink-0"
                    :height="14"
                    :title="$t('复制')"
                    :width="14"
                    @click="copyText(sharedRepoURL)"
                  />
                </div>
                <span
                  v-else
                  class="text-[12px] bkms-text-title"
                  >{{ isBareGit ? $t('未填写') : '--' }}</span
                >
              </template>
            </FieldItem>
            <FieldItem
              v-else-if="sharedSourceType === 'pipeline'"
              :container-height="20"
              :field-value="$t('流水线')"
              :value="sharedPipelineID || '--'"
              value-color="var(--bkms-neutral-1)"
            />
            <FieldItem
              v-else-if="sharedSourceType === 'imageRegistry'"
              :container-height="20"
              :field-value="$t('镜像仓库地址')"
              :value="sharedImageConfig?.name || '--'"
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
          </div>
        </BkmsContent>

        <BkmsContent
          class="info-title shrink-0 shadow-[0_2px_4px_0_var(--bkms-shadow-card)]"
          :show-edit-icon="showSingleSourceDetail"
          :title="$t('构建配置')"
          @edit="openSharedConfigEditor"
        >
          <div
            v-if="showSingleSourceDetail"
            class="bkms-bg-card"
          >
            <div class="p-[16px] pl-[60px]">
              <BuildConfigDetail
                :config="sharedConfig"
                hide-source
                @view="openSharedConfigEditor"
              />
            </div>
          </div>
          <div
            v-else
            class="p-[16px] bkms-bg-card"
          >
            <TableException
              v-if="loaded && loadFailed"
              type="error"
              @refresh="fetchConfigs"
            />
            <div
              v-else-if="loaded && !canCreateConfig"
              class="py-[32px]"
            >
              <Exception
                :description="
                  sharedSourceType === 'imageRegistry'
                    ? $t('还没有镜像仓库构建配置，请先设置构建来源')
                    : $t('还没有流水线构建配置，请先设置构建来源')
                "
                scene="part"
                type="empty"
              >
                <Button
                  class="mt-[12px]"
                  theme="primary"
                  @click="openSourceEditor"
                >
                  {{ $t('设置构建来源') }}
                </Button>
              </Exception>
            </div>
            <div
              v-else-if="loaded && !configs.length"
              class="py-[32px]"
            >
              <Exception
                :description="$t('还没有构建配置，新建后即可执行构建')"
                scene="part"
                type="empty"
              >
                <Button
                  v-if="canCreateConfig"
                  class="mt-[12px]"
                  theme="primary"
                  @click="openCreate"
                >
                  {{ $t('新建配置') }}
                </Button>
              </Exception>
            </div>
            <template v-else-if="loaded">
              <FlexRow class="mb-[12px]">
                <template #left>
                  <Button
                    v-if="canCreateConfig"
                    theme="primary"
                    @click="openCreate"
                  >
                    {{ $t('新建配置') }}
                  </Button>
                </template>
                <template #right>
                  <SearchSelect
                    v-model="searchValue"
                    class="w-[520px] bkms-bg-card"
                    :data="searchData"
                    :placeholder="searchPlaceholder"
                    unique-select
                    value-behavior="need-key"
                  />
                </template>
              </FlexRow>
              <Table
                :data="filteredConfigs"
                :expand-config="expandConfig"
                :row-config="{ isHover: true, keyField: 'id' }"
                :sort-config="sortConfig"
              >
                <template #empty>
                  <TableException
                    :type="searchValue.length ? 'search' : 'empty'"
                    @clear="clearSearch"
                  />
                </template>
                <TableColumn
                  fixed="left"
                  type="expand"
                  width="30"
                >
                  <template #content="{ row }">
                    <div class="px-[48px] py-[16px] bkms-bg-subtle">
                      <BuildConfigDetail
                        :config="row"
                        hide-source
                        @view="editorRef?.open('edit', row)"
                      />
                    </div>
                  </template>
                </TableColumn>
                <TableColumn
                  field="name"
                  fixed="left"
                  :label="$t('配置名称')"
                  :min-width="180"
                >
                  <template #default="{ row }">
                    <div class="flex items-center gap-[6px] min-w-0 column-config-name">
                      <Button
                        class="min-w-0"
                        text
                        theme="primary"
                        @click.stop="editorRef?.open('edit', row)"
                      >
                        <OverflowTitle
                          :key="row.id"
                          type="tips"
                        >
                          {{ row.name }}
                        </OverflowTitle>
                      </Button>
                      <Tag
                        v-if="row.isDefault"
                        v-bk-tooltips="$t('执行构建或从源码部署时默认选中此配置')"
                        class="shrink-0"
                        size="small"
                        theme="info"
                      >
                        {{ $t('默认') }}
                      </Tag>
                    </div>
                  </template>
                </TableColumn>
                <TableColumn
                  field="defaultBranch"
                  :label="$t('默认分支')"
                  :min-width="120"
                  show-overflow="tooltip"
                >
                  <template #default="{ row }">{{ row.repoBuildConfig?.defaultBranch || '--' }}</template>
                </TableColumn>
                <!-- 构建镜像、运行镜像只显示最后一段名字，悬停查看完整地址 -->
                <TableColumn
                  field="builderImage"
                  :label="$t('构建镜像')"
                  :min-width="160"
                >
                  <template #default="{ row }">
                    <span
                      v-if="getImage(row, 'builderImage')"
                      v-bk-tooltips="getImage(row, 'builderImage')"
                      class="block truncate"
                    >
                      {{ displayImage(row, 'builderImage') }}
                    </span>
                    <span v-else>--</span>
                  </template>
                </TableColumn>
                <TableColumn
                  field="runnerImage"
                  :label="$t('运行镜像')"
                  :min-width="200"
                >
                  <template #default="{ row }">
                    <span
                      v-if="getImage(row, 'runnerImage')"
                      v-bk-tooltips="getImage(row, 'runnerImage')"
                      class="block truncate"
                    >
                      {{ displayImage(row, 'runnerImage') }}
                    </span>
                    <span v-else>--</span>
                  </template>
                </TableColumn>
                <TableColumn
                  field="updatedBy"
                  :label="$t('更新人')"
                  :min-width="100"
                  show-overflow="tooltip"
                >
                  <template #default="{ row }">{{ row.updatedBy || '--' }}</template>
                </TableColumn>
                <TableColumn
                  field="updatedAt"
                  :label="$t('更新时间')"
                  :min-width="170"
                  sortable
                >
                  <template #default="{ row }">{{ row.updatedAt ? formatDateString(row.updatedAt) : '--' }}</template>
                </TableColumn>
                <TableColumn
                  fixed="right"
                  :label="$t('操作')"
                  :width="168"
                >
                  <template #default="{ row }">
                    <div class="flex items-center gap-[12px]">
                      <Button
                        text
                        theme="primary"
                        @click.stop="editorRef?.open('edit', row)"
                      >
                        {{ $t('编辑') }}
                      </Button>
                      <Button
                        v-if="canCreateConfig"
                        v-bk-tooltips="
                          row.isDefault
                            ? $t('已是默认配置')
                            : $t('设为默认后，执行构建和从源码部署会默认选中这份配置。')
                        "
                        :disabled="row.isDefault"
                        text
                        theme="primary"
                        @click.stop="handleSetDefault(row)"
                      >
                        {{ $t('设为默认') }}
                      </Button>
                      <Dropdown
                        v-if="canCreateConfig"
                        placement="bottom-end"
                        :popover-options="{ clickContentAutoHide: true }"
                        trigger="click"
                      >
                        <i
                          class="row-more-trigger bkms-icon bkms-icon-more-fill ml-[-4px] inline-flex size-[16px] cursor-pointer items-center justify-center rounded-bkms-tag text-[16px] leading-none hover:bkms-bg-subtle"
                        ></i>
                        <template #content>
                          <Dropdown.DropdownMenu>
                            <Dropdown.DropdownItem @click="editorRef?.open('copy', row)">
                              {{ $t('克隆') }}
                            </Dropdown.DropdownItem>
                            <Dropdown.DropdownItem
                              v-bk-tooltips="{
                                content: $t('默认配置不能删除，请先把其他配置设为默认'),
                                disabled: !row.isDefault,
                                placement: 'left',
                              }"
                              :class="{
                                'is-disabled !text-bkms-navy-5 !cursor-not-allowed': row.isDefault,
                              }"
                              @click="!row.isDefault && handleDelete(row)"
                            >
                              {{ $t('删除') }}
                            </Dropdown.DropdownItem>
                          </Dropdown.DropdownMenu>
                        </template>
                      </Dropdown>
                    </div>
                  </template>
                </TableColumn>
              </Table>
            </template>
          </div>
        </BkmsContent>
      </div>
    </Skeleton>

    <BuildConfigEditor
      ref="editorRef"
      :configs="configs"
      :source="appSource"
      @saved="refreshAfterChange"
    />
    <BuildSourceEditor
      v-model:builder-data="sourceData"
      v-model:is-show="showSourceEditor"
      :code-source-notice="codeSourceNotice"
      :configs="configs"
      :creates-default-config="!loadFailed && !updatesCodeSource"
      :image-source-notice="imageSourceNotice"
      :pipeline-source-notice="pipelineSourceNotice"
      :saving="sourceSaving"
      :title="$t('编辑构建来源')"
      :type="sourceEditingType"
      @confirm="handleSourceSave"
    />
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, ref, watch } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { Button, Dropdown, Exception, InfoBox, Message, OverflowTitle, SearchSelect, Tag } from 'bkui-vue';
  import { Copy } from 'bkui-vue/lib/icon';
  import { cloneDeep } from 'lodash-es';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { type BuildSourceOutputObj, type UpdateBuildConfigRequest } from '~/@types/v1/builds';
  import { type BuildConfigProfile, BuildConfigsService } from '~/api/modules/build-configs';
  import { appendTraceId } from '~/api/trace-id';
  import { copyText } from '~/common/util';
  import BkmsContent from '~/components/bkms-content.vue';
  import FieldItem from '~/components/field-item.vue';
  import FlexRow from '~/components/flex-row.vue';
  import Layout from '~/components/skeleton/skeleton-layout';
  import Skeleton from '~/components/skeleton/skeleton.vue';
  import TableException from '~/components/table-exception.vue';
  import { resolveGitRepositoryProvider, useSavedGitRepository } from '~/composables/use-git-repository-credentials';
  import { type ISearchValue, type ISelectKey, useTableSearchSelect } from '~/composables/use-search';
  import { useSearchPlaceholder } from '~/composables/use-search-placeholder';
  import { normalizeTagConfig } from '~/composables/use-tag-config';
  import useTime from '~/composables/use-time';
  import { createImageBuildConfig, serializeImageBuildConfig } from '~/pages/application/image-build-config';
  import { useAppDetail } from '~/stores/app-detail';
  import { useSourceProvidersStore } from '~/stores/source-providers';

  import { BUILD_CONFIG_ACTION_QUERY } from './build-tabs';
  import BuildConfigDetail from './components/build-config-detail.vue';
  import BuildConfigEditor from './components/build-config-editor.vue';
  import BuildSourceEditor from './components/build-source-editor.vue';
  import { createDefaultRepoConfig, NEW_CONFIG_KEY } from './components/builder-form';

  import type { BuilderData, BuilderType } from './components/builder-form';

  type PlatformImageField = 'builderImage' | 'runnerImage';
  type SourceEditingData = BuilderData;
  type SourceType = BuilderType;

  const emit = defineEmits<{ change: [configs: BuildConfigProfile[]] }>();

  const { t } = useI18n();
  const { formatDateString } = useTime();
  const { createPlaceholder } = useSearchPlaceholder();
  const appDetailStore = useAppDetail();
  const sourceProviders = useSourceProvidersStore();
  const route = useRoute();
  const router = useRouter();

  const editorRef = ref<InstanceType<typeof BuildConfigEditor>>();
  const configs = ref<BuildConfigProfile[]>([]);
  const appSource = ref<BuildSourceOutputObj | null>(null);
  const loaded = ref(false);
  /** 构建配置列表加载失败，不能当作没有配置处理 */
  const loadFailed = ref(false);
  const showSourceEditor = ref(false);
  const sourceSaving = ref(false);
  const sourceEditingType = ref<SourceType>('codeRepository');
  const sourceData = ref<SourceEditingData>({});
  /** 代码库已保存但部分默认分支保存失败时，记录本次已写入的分支，重试时跳过。 */
  const savedSourceBranches = new Map<string, string>();
  let sourcePartiallySaved = false;

  const searchData = ref<ISelectKey<BuildConfigProfile>[]>([
    {
      id: 'name',
      name: t('配置名称'),
      field: 'name',
      fuzzy: true,
    },
    {
      id: 'buildMode',
      name: t('构建方式'),
      field: 'buildMode',
      multiple: true,
      children: [
        { id: 'repositoryDockerfile', name: t('仓库 Dockerfile') },
        { id: 'platform', name: t('平台通用构建') },
      ],
      handleFilter: (row, values) => values.some(value => value.id === buildModeId(row)),
    },
    {
      id: 'defaultBranch',
      name: t('默认分支'),
      field: 'repoBuildConfig.defaultBranch',
      fuzzy: true,
    },
    {
      id: 'builderImage',
      name: t('构建镜像'),
      field: 'builderImage',
      fuzzy: true,
      handleFilter: (row, values) => matchImage(row, 'builderImage', values),
    },
    {
      id: 'runnerImage',
      name: t('运行镜像'),
      field: 'runnerImage',
      fuzzy: true,
      handleFilter: (row, values) => matchImage(row, 'runnerImage', values),
    },
  ]);
  const { searchValue, tableDataMatchSearch: filteredConfigs } = useTableSearchSelect(configs, searchData);
  const searchPlaceholder = computed(() =>
    createPlaceholder({
      type: 'searchSelect',
      maxShowCount: 5,
      labels: ['配置名称', '构建方式', '默认分支', '构建镜像', '运行镜像'],
    }),
  );

  const expandConfig = {
    showIcon: true,
    iconOpen: 'bkms-icon bkms-icon-down-shape !text-bkms-navy-5 hover:!bkms-text-body p-[2px]',
    iconClose: 'bkms-icon bkms-icon-right-shape !text-bkms-navy-5 hover:!bkms-text-body p-[2px]',
  };
  /** 更新时间列本地排序；首次点击为升序，从早到晚。 */
  const sortConfig = {
    remote: false,
    trigger: 'cell',
    orders: ['asc', 'desc', null] as ('asc' | 'desc' | null)[],
  };

  /**
   * 应用级共享的那份构建配置，即默认配置。
   * 流水线详情、来源回显和切换来源时的整包更新都基于它；
   * 列表未标出 isDefault 时，再按构建来源接口的 defaultConfigID 查找。
   */
  const sharedConfig = computed(
    () =>
      configs.value.find(item => item.isDefault) ??
      configs.value.find(item => item.id && item.id === appSource.value?.defaultConfigID) ??
      configs.value[0],
  );
  /** 构建来源是应用级，优先读取应用来源记录，不从单份配置推断。 */
  const sharedSourceType = computed<'imageRegistry' | SourceType>(() => {
    const sourceType =
      appSource.value?.sourceType ||
      sharedConfig.value?.sourceType ||
      appDetailStore.appDetail?.buildConfig?.sourceType;
    if (sourceType === 'pipeline' || sourceType === 'imageRegistry') return sourceType;
    return 'codeRepository';
  });
  /** 已是源码仓库时只更新代码库，否则整包保存并生成默认配置。 */
  const updatesCodeSource = computed(
    () =>
      sharedSourceType.value === 'codeRepository' &&
      (appSource.value?.sourceType === 'codeRepository' || configs.value.length > 0),
  );
  /** 只有代码仓库支持多份配置。 */
  const canCreateConfig = computed(() => sharedSourceType.value === 'codeRepository');
  /** 流水线和镜像仓库只有一份，用详情；代码仓库即使只有一份也用表格。 */
  const showSingleSourceDetail = computed(
    () =>
      loaded.value &&
      (sharedSourceType.value === 'pipeline' || sharedSourceType.value === 'imageRegistry') &&
      !!sharedConfig.value,
  );
  const sharedRepoURL = computed(
    () => appSource.value?.codeRepo?.repoURL || sharedConfig.value?.repoBuildConfig?.repoURL || '',
  );
  /** 应用共用的代码库；还没有配置时取来源记录。 */
  const sharedGitRepository = computed(() =>
    sharedSourceType.value === 'codeRepository'
      ? sharedConfig.value?.repoBuildConfig || appSource.value?.codeRepo
      : undefined,
  );
  const isBareGit = computed(
    () =>
      !!sharedGitRepository.value &&
      resolveGitRepositoryProvider(sharedGitRepository.value.type, sourceProviders.providers)?.spec === 'bare_git',
  );
  const { repository: savedRepository } = useSavedGitRepository(
    () => appDetailStore.appDetail?.workspaceID,
    () => sharedGitRepository.value,
  );
  const sharedPipelineID = computed(
    () => appSource.value?.pipeline?.pipelineID || sharedConfig.value?.pipelineBuildConfig?.pipelineID || '',
  );
  /** 已保存的镜像仓库配置；名称、凭证模式和账号取自同一份，避免混用。 */
  const sharedImageConfig = computed(() =>
    [sharedConfig.value?.imageBuildConfig, appDetailStore.appDetail?.buildConfig?.imageBuildConfig].find(
      image => image?.name,
    ),
  );
  const sourceLabel = computed(() => {
    if (!appSource.value?.sourceType && !sharedConfig.value && !appDetailStore.appDetail?.buildConfig?.sourceType)
      return '--';
    if (sharedSourceType.value === 'pipeline') return t('流水线');
    if (sharedSourceType.value === 'imageRegistry') return t('镜像仓库');
    return t('源码仓库');
  });
  const codeSourceNotice = computed(() =>
    configs.value.length
      ? t('同一应用共用同一个代码库，修改后将同步更新当前应用的全部 {count} 份构建配置。', {
          count: configs.value.length,
        })
      : '',
  );
  const pipelineSourceNotice = computed(() =>
    sharedSourceType.value !== 'pipeline' && configs.value.length > 1
      ? t(
          '当前应用共有 {count} 份构建配置。切换为「流水线」后仅支持单份配置，保存后原有构建配置将被替换为该流水线配置。',
          {
            count: configs.value.length,
          },
        )
      : '',
  );
  const imageSourceNotice = computed(() =>
    sharedSourceType.value !== 'imageRegistry' && configs.value.length > 1
      ? t(
          '当前应用共有 {count} 份构建配置。切换为「镜像仓库」后仅支持单份配置，保存后原有构建配置将被替换为该镜像仓库配置。',
          {
            count: configs.value.length,
          },
        )
      : '',
  );

  /** 用应用级来源覆盖每份配置上的来源和代码库，避免同一应用出现混用。 */
  function alignConfigsWithSource(items: BuildConfigProfile[], source: BuildSourceOutputObj | null) {
    const sourceType = source?.sourceType;
    if (!sourceType) return items;
    return items.map(item => {
      if (sourceType === 'codeRepository') {
        const repo = source?.codeRepo;
        return {
          ...item,
          sourceType,
          pipelineBuildConfig: undefined,
          imageBuildConfig: undefined,
          repoBuildConfig: {
            ...item.repoBuildConfig,
            repoAlias: repo?.repoAlias ?? item.repoBuildConfig?.repoAlias,
            repoURL: repo?.repoURL ?? item.repoBuildConfig?.repoURL,
            type: repo?.type ?? item.repoBuildConfig?.type,
          },
        };
      }
      if (sourceType === 'pipeline') {
        return {
          ...item,
          sourceType,
          repoBuildConfig: undefined,
          imageBuildConfig: undefined,
          pipelineBuildConfig: {
            ...item.pipelineBuildConfig,
            pipelineID: source?.pipeline?.pipelineID ?? item.pipelineBuildConfig?.pipelineID,
          },
        };
      }
      if (sourceType === 'imageRegistry') {
        return {
          ...item,
          sourceType,
          repoBuildConfig: undefined,
          pipelineBuildConfig: undefined,
        };
      }
      return { ...item, sourceType };
    });
  }

  function buildModeId(row: BuildConfigProfile) {
    return row.repoBuildConfig?.imageBuildMode === 'platform' ? 'platform' : 'repositoryDockerfile';
  }

  function clearSearch() {
    searchValue.value = [];
  }

  function confirmSwitchToSingleSource(nextType: 'imageRegistry' | 'pipeline') {
    return new Promise<boolean>(resolve => {
      let settled = false;
      const finish = (confirmed: boolean) => {
        if (settled) return;
        settled = true;
        resolve(confirmed);
      };
      const isImage = nextType === 'imageRegistry';
      InfoBox({
        title: isImage ? t('确认切换构建来源为「镜像仓库」？') : t('确认切换构建来源为「流水线」？'),
        content: isImage
          ? t('切换后当前应用的 {count} 份构建配置将被清理，仅保留单份镜像仓库配置。', {
              count: configs.value.length,
            })
          : t('切换后当前应用的 {count} 份构建配置将被清理，仅保留单份流水线配置。', {
              count: configs.value.length,
            }),
        headerAlign: 'center',
        footerAlign: 'center',
        contentAlign: 'center',
        confirmButtonTheme: 'danger',
        confirmText: t('确认切换'),
        cancelText: t('取消'),
        onConfirm() {
          finish(true);
        },
        onCancel() {
          finish(false);
        },
      });
    });
  }

  /** 列表只展示镜像地址最后一段，完整地址由悬停提示给出。 */
  function displayImage(row: BuildConfigProfile, key: PlatformImageField) {
    return shortImage(getImage(row, key)) || '--';
  }

  async function fetchConfigs() {
    if (!appDetailStore.appID) return;
    const appID = appDetailStore.appID;
    const [items, source] = await Promise.all([
      BuildConfigsService.list({ appID }).catch(() => null),
      BuildConfigsService.getSource({ appID }).catch(() => null),
    ]);
    loadFailed.value = items === null;
    appSource.value = source?.sourceType ? source : null;
    configs.value = alignConfigsWithSource(Array.isArray(items) ? items : [], appSource.value);
    loaded.value = true;
  }

  /** 仅平台通用构建返回构建镜像和运行镜像。 */
  function getImage(row: BuildConfigProfile, key: PlatformImageField) {
    if (row.sourceType === 'pipeline' || row.repoBuildConfig?.imageBuildMode !== 'platform') return '';
    return row.repoBuildConfig?.platformBuildConfig?.[key] || '';
  }

  function handleDelete(row: BuildConfigProfile) {
    InfoBox({
      title: t('确认删除该构建配置？'),
      content: t('删除「{0}」后不能再用它执行构建，已有构建记录和制品保留。', [row.name]),
      headerAlign: 'center',
      footerAlign: 'center',
      contentAlign: 'left',
      confirmButtonTheme: 'danger',
      confirmText: t('删除'),
      cancelText: t('取消'),
      async onConfirm() {
        const ok = await BuildConfigsService.remove(
          { appID: appDetailStore.appID, configID: row.id },
          { interceptorErr: false, needStatus: true },
        )
          .then(() => true)
          .catch(err => {
            // 失败原因直接使用接口返回的信息。
            Message({
              theme: 'error',
              message: appendTraceId(err?.error?.message || t('删除失败'), err?.traceId),
            });
            return false;
          });
        if (!ok) return;
        Message({ theme: 'success', message: t('删除成功') });
        await refreshAfterChange();
      },
    });
  }

  /** 从基本信息页点流水线「查看配置」进入时直接打开侧滑；参数用完即从 URL 移除，避免刷新时重复触发。 */
  async function handleQueryAction() {
    const { [BUILD_CONFIG_ACTION_QUERY]: action, ...query } = route.query;
    if (!action) return;
    router.replace({ query });
    // 等子组件拿到最新配置和来源
    await nextTick();
    if (action === 'edit' && showSingleSourceDetail.value) openSharedConfigEditor();
  }

  async function handleSetDefault(row: BuildConfigProfile) {
    const ok = await BuildConfigsService.setDefault({ appID: appDetailStore.appID, configID: row.id })
      .then(() => true)
      .catch(() => false);
    if (!ok) return;
    Message({ theme: 'success', message: t('已将「{0}」设为默认配置', [row.name]) });
    await refreshAfterChange();
  }

  async function handleSourceSave(branches: Record<string, string> = {}) {
    if (sourceSaving.value) return;
    sourceSaving.value = true;
    const ok = await handleSourceSubmit(branches).finally(() => {
      sourceSaving.value = false;
    });
    if (!ok) return;
    sourcePartiallySaved = false;
    Message({ theme: 'success', message: t('构建来源已保存') });
    showSourceEditor.value = false;
    await refreshAfterChange();
  }

  /** 按来源类型提交构建来源，返回是否保存成功。 */
  async function handleSourceSubmit(branches: Record<string, string>): Promise<boolean> {
    const data = sourceData.value;
    const nextType: SourceType =
      data.sourceType === 'pipeline'
        ? 'pipeline'
        : data.sourceType === 'imageRegistry'
          ? 'imageRegistry'
          : 'codeRepository';
    if (
      (nextType === 'pipeline' || nextType === 'imageRegistry') &&
      sharedSourceType.value !== nextType &&
      configs.value.length > 1
    ) {
      const confirmed = await confirmSwitchToSingleSource(nextType);
      if (!confirmed) return false;
    }
    if (nextType === 'imageRegistry') {
      if (!data.imageBuildConfig?.name) {
        Message({ theme: 'warning', message: t('请先填写镜像仓库') });
        return false;
      }
      const savedImage = sharedImageConfig.value;
      // 只有原来就是自定义凭证时，才存在可沿用或需要清除的应用账号
      const originalUsername =
        sharedSourceType.value === 'imageRegistry' && !savedImage?.useWorkspaceCredential
          ? savedImage?.username
          : undefined;
      const ok = await BuildConfigsService.saveWhole(
        {
          appID: appDetailStore.appID,
          codeRepo: null,
          image: serializeImageBuildConfig(data.imageBuildConfig, originalUsername),
          pipeline: null,
          sourceType: 'imageRegistry',
          tagConfig: null,
        } as unknown as UpdateBuildConfigRequest,
        { interceptorErr: false, needStatus: true },
      )
        .then(() => true)
        .catch(err => {
          Message({ theme: 'error', message: appendTraceId(err?.error?.message || t('保存失败'), err?.traceId) });
          return false;
        });
      if (!ok) return false;
    } else if (nextType === 'pipeline') {
      if (!data.pipelineBuildConfig?.pipelineID) {
        Message({ theme: 'warning', message: t('请先选择流水线') });
        return false;
      }
      const ok = await BuildConfigsService.saveWhole(
        {
          appID: appDetailStore.appID,
          codeRepo: null,
          image: null,
          pipeline: data.pipelineBuildConfig,
          sourceType: 'pipeline',
          tagConfig: normalizeTagConfig(data.tagConfig),
        } as unknown as UpdateBuildConfigRequest,
        { interceptorErr: false, needStatus: true },
      )
        .then(() => true)
        .catch(err => {
          Message({ theme: 'error', message: appendTraceId(err?.error?.message || t('保存失败'), err?.traceId) });
          return false;
        });
      if (!ok) return false;
    } else {
      const repo = data.repoBuildConfig;
      if (!repo?.repoURL) {
        Message({ theme: 'warning', message: t('请先选择代码库') });
        return false;
      }
      const sourceRepo = {
        password: repo.password,
        repoAlias: repo.repoAlias,
        repoURL: repo.repoURL,
        type: repo.type || 'TGit',
        username: repo.username,
      };
      const request = updatesCodeSource.value
        ? BuildConfigsService.updateSource(
            { appID: appDetailStore.appID, codeRepo: sourceRepo },
            { interceptorErr: false, needStatus: true },
          )
        : BuildConfigsService.saveWhole(
            {
              appID: appDetailStore.appID,
              codeRepo: {
                ...repo,
                ...sourceRepo,
                defaultBranch:
                  branches[NEW_CONFIG_KEY] ||
                  repo.defaultBranch ||
                  sharedConfig.value?.repoBuildConfig?.defaultBranch ||
                  'master',
                imageBuildMode: repo.imageBuildMode || 'repositoryDockerfile',
                // 仓库 Dockerfile 模式下不能携带平台构建配置，否则后端校验不通过
                platformBuildConfig: repo.imageBuildMode === 'platform' ? repo.platformBuildConfig : undefined,
              },
              image: null,
              pipeline: null,
              sourceType: 'codeRepository',
              tagConfig: normalizeTagConfig(data.tagConfig) ?? sharedConfig.value?.tagConfig ?? null,
            } as unknown as UpdateBuildConfigRequest,
            { interceptorErr: false, needStatus: true },
          );
      const ok = await request
        .then(() => true)
        .catch(err => {
          Message({ theme: 'error', message: appendTraceId(err?.error?.message || t('保存失败'), err?.traceId) });
          return false;
        });
      if (!ok) return false;
      if (updatesCodeSource.value && !(await saveSourceBranches(branches))) return false;
    }
    return true;
  }

  function matchImage(row: BuildConfigProfile, key: PlatformImageField, values: ISearchValue['values']) {
    const keyword = values
      .map(value => value.id)
      .join('')
      .toLowerCase();
    if (!keyword) return true;
    const image = getImage(row, key).toLowerCase();
    return image.includes(keyword) || shortImage(image).includes(keyword);
  }

  function openCreate() {
    if (!canCreateConfig.value) {
      Message({ theme: 'warning', message: t('只有源码仓库来源支持多份构建配置') });
      return;
    }
    if (!sharedRepoURL.value) {
      Message({ theme: 'warning', message: t('请先在构建来源中选择代码库') });
      openSourceEditor();
      return;
    }
    editorRef.value?.open('create');
  }

  function openSharedConfigEditor() {
    if (sharedConfig.value) editorRef.value?.open('edit', sharedConfig.value);
  }

  function openSourceEditor() {
    savedSourceBranches.clear();
    sourcePartiallySaved = false;
    const current = sharedConfig.value;
    const type: SourceType = sharedSourceType.value;
    sourceEditingType.value = type;
    const repo = cloneDeep(current?.repoBuildConfig) || createDefaultRepoConfig();
    if (type === 'codeRepository' && appSource.value?.codeRepo) {
      repo.repoAlias = appSource.value.codeRepo.repoAlias ?? repo.repoAlias;
      repo.repoURL = appSource.value.codeRepo.repoURL ?? repo.repoURL;
      repo.type = appSource.value.codeRepo.type ?? repo.type;
    }
    const pipeline = cloneDeep(current?.pipelineBuildConfig) || { pipelineID: '', params: {} };
    if (type === 'pipeline' && appSource.value?.pipeline?.pipelineID) {
      pipeline.pipelineID = appSource.value.pipeline.pipelineID;
    }
    sourceData.value = {
      sourceType: type,
      imageBuildConfig: createImageBuildConfig(sharedImageConfig.value),
      repoBuildConfig: repo,
      pipelineBuildConfig: pipeline,
      tagConfig: cloneDeep(current?.tagConfig),
    };
    showSourceEditor.value = true;
  }

  /** 增删改后刷新列表，并通知外层同步应用详情里的默认配置 */
  async function refreshAfterChange() {
    await fetchConfigs();
    emit('change', configs.value);
  }

  /** 逐份保存重选的默认分支；失败时保留侧滑，再次保存只提交未完成的配置。 */
  async function saveSourceBranches(branches: Record<string, string>) {
    const pending = configs.value.flatMap(item => {
      const saved = savedSourceBranches.get(item.id);
      // 部分失败后改选其他代码库时，把本次已改过的配置恢复为原分支
      const branch =
        branches[item.id] || branches[NEW_CONFIG_KEY] || (saved ? item.repoBuildConfig?.defaultBranch : undefined);
      return branch && branch !== saved ? [{ branch, item }] : [];
    });
    if (!pending.length) return true;
    // 单份配置接口会整份覆盖构建选项和推荐版本号，保存前重新读取，避免写回打开侧滑时的旧内容
    let latest: BuildConfigProfile[] = [];
    let listError: undefined | { error?: { message?: string }; traceId?: string };
    try {
      latest = await BuildConfigsService.list({ appID: appDetailStore.appID }, { interceptorErr: false });
    } catch (err) {
      listError = err as typeof listError;
    }
    const latestByID = new Map(latest.map(item => [item.id, item]));
    const results = await Promise.allSettled(
      pending.map(({ branch, item }) => {
        if (listError) return Promise.reject(listError);
        const current = latestByID.get(item.id);
        if (!current) return Promise.reject({ error: { message: t('保存失败') } });
        return BuildConfigsService.update(
          {
            appID: appDetailStore.appID,
            codeRepo: { ...current.repoBuildConfig, defaultBranch: branch },
            configID: item.id,
            name: current.name,
            tagConfig: current.tagConfig,
          },
          { interceptorErr: false, needStatus: true },
        );
      }),
    );
    const failedNames: string[] = [];
    let firstError: undefined | { error?: { message?: string }; traceId?: string };
    results.forEach((result, index) => {
      const { branch, item } = pending[index];
      if (result.status === 'fulfilled') {
        savedSourceBranches.set(item.id, branch);
        return;
      }
      failedNames.push(item.name);
      firstError ??= result.reason;
    });
    if (!failedNames.length) return true;
    sourcePartiallySaved = true;
    const reason = firstError?.error?.message || t('保存失败');
    Message({
      theme: 'error',
      message: appendTraceId(
        t('代码库已更新，但「{names}」的默认分支保存失败：{reason}', { names: failedNames.join('、'), reason }),
        firstError?.traceId,
      ),
    });
    return false;
  }

  function shortImage(image: string) {
    return image ? image.slice(image.lastIndexOf('/') + 1) : '';
  }

  watch(
    () => appDetailStore.appID,
    () => {
      searchValue.value = [];
      loaded.value = false;
      fetchConfigs().then(handleQueryAction);
    },
    { immediate: true },
  );

  // 部分保存后关闭侧滑时，同步已生效的代码库和分支
  watch(showSourceEditor, open => {
    if (open || !sourcePartiallySaved) return;
    sourcePartiallySaved = false;
    void refreshAfterChange();
  });

  defineExpose({ refresh: fetchConfigs });
</script>

<style lang="postcss" scoped>
  .info-title :deep(.bkms-content-title) {
    background-color: var(--bkms-neutral-6);
  }

  .column-config-name :deep(.bk-button-text .text-ov) {
    min-height: 20px;
    line-height: 20px;
  }
</style>
