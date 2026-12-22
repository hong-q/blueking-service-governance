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
  <div :class="isHelmLike ? 'w-full' : 'flex h-full flex-col overflow-hidden'">
    <!-- Helm、Agones 保持原有页头和构建配置入口 -->
    <div
      v-if="isHelmLike"
      class="h-[52px] flex items-center justify-between px-[24px] bkms-bg-card shadow-[0_3px_4px_0_var(--bkms-shadow-header)]"
    >
      <div class="text-[16px] bkms-text-title">{{ $t('构建管理') }}</div>
      <Button
        text
        theme="primary"
        @click="handleBeforeEditBuilder"
      >
        <i class="bkms-icon bkms-icon-setting-line mr-[4px] text-[14px]"></i>
        <span class="text-[14px]">{{ $t('构建配置') }}</span>
      </Button>
    </div>
    <div :class="isHelmLike ? 'p-[16px]' : 'flex-1 overflow-auto p-[16px]'">
      <!-- 只有源码构建走内置流水线，才会调度到绑定的私有构建机 -->
      <BuildNodeStatusAlert v-if="usesBuiltinPipeline" />
      <Skeleton
        :loading="loading"
        theme="gray"
      >
        <template #loading>
          <Layout.shape
            class="mb-[16px]"
            :height="34"
            width="100%"
          />
          <Layout.shape class="mr-[10px]" />
          <Layout.shape :width="400" />
          <Layout.table class="mt-[10px]" />
        </template>
        <Alert
          v-if="missingBuildConfig"
          class="mb-[16px]"
          theme="info"
        >
          <template #title>
            {{ $t('还没有构建配置，新建后即可执行构建') }}
            <Button
              class="ml-[8px]"
              text
              theme="primary"
              @click="goBuildConfigs"
            >
              {{ $t('前往新建') }}
            </Button>
          </template>
        </Alert>
        <div
          class="overflow-hidden rounded-bkms-card bkms-bg-card p-[16px] shadow-[0_2px_4px_0_var(--bkms-shadow-card)]"
        >
          <FlexRow>
            <template #left>
              <div class="flex">
                <Button
                  v-if="isImageRegistry"
                  v-bk-tooltips="$t('应用的镜像来源为镜像仓库，无需执行构建')"
                  class="mr-[10px]"
                  disabled
                  theme="primary"
                >
                  {{ $t('执行构建') }}
                </Button>
                <Button
                  v-else-if="missingBuildConfig"
                  v-bk-tooltips="$t('还没有构建配置，请先在「构建配置」中新建')"
                  class="mr-[10px]"
                  disabled
                  theme="primary"
                >
                  {{ $t('执行构建') }}
                </Button>
                <Popover
                  v-else
                  hide-ignore-reference
                  :is-show="showPopConfirm"
                  placement="bottom-start"
                  theme="light"
                  trigger="manual"
                >
                  <Button
                    class="mr-[10px]"
                    theme="primary"
                    @click="showPopConfirm = true"
                  >
                    {{ $t('执行构建') }}
                  </Button>
                  <template #content>
                    <div>
                      <div class="pb-[16px] text-[14px]">{{ $t('执行配置') }}</div>
                      <Form
                        ref="executeFormRef"
                        form-type="vertical"
                        :model="formData"
                        :rules="rules"
                      >
                        <!-- 多份构建配置时，选择本次执行构建使用的配置 -->
                        <Form.FormItem
                          v-if="supportsMultiBuildConfig"
                          :label="$t('构建配置')"
                          property="buildConfigID"
                        >
                          <BuildConfigSelect
                            v-model="formData.buildConfigID"
                            class="w-[400px]"
                            :configs="buildConfigs"
                            @update:model-value="handleExecuteBuildConfigChange"
                          />
                        </Form.FormItem>
                        <CodeRevisionField
                          ref="branchSelectRef"
                          v-model="formData.revision"
                          v-model:revision-type="formData.revisionType"
                          control-class="w-[400px]"
                          :default-revision="defaultRevision"
                          :description="$t('值会通过变量 {0} 传给流水线', ['BKMS_REPO_REVISION'])"
                          :repository-id="repoAlias"
                          :required="isBuildFieldRequired"
                          :show-source="showCodeSource"
                          :workspace-id="workspaceId"
                          @confirm="handleRevisionConfirm"
                        />
                        <Form.FormItem
                          :description="$t('值会通过变量 {0} 传给流水线', ['BKMS_IMAGE_TAG'])"
                          :label="$t('版本号（镜像 Tag）')"
                          property="tag"
                          :required="isBuildFieldRequired"
                        >
                          <Input
                            v-model.trim="formData.tag"
                            class="w-[400px]"
                            clearable
                            :placeholder="`${$t('请输入，例如')}v1.0.0-alpha.1`"
                          />
                          <p
                            v-if="recommendTag"
                            class="bkms-text-secondary"
                          >
                            {{ $t('推荐版本号') }}：{{ recommendTag }}
                          </p>
                        </Form.FormItem>
                      </Form>
                      <div class="flex justify-end mt-[10px]">
                        <Button
                          :loading="isLoading"
                          size="small"
                          theme="primary"
                          @click="handleExecuteSource"
                        >
                          {{ $t('确认') }}
                        </Button>
                        <Button
                          class="ml-[8px]"
                          size="small"
                          @click="showPopConfirm = false"
                        >
                          {{ $t('取消') }}
                        </Button>
                      </div>
                    </div>
                  </template>
                </Popover>
              </div>
            </template>
            <!-- 搜索框单独放在工具栏右侧 -->
            <template #right>
              <Input
                v-model.trim="searchValue"
                class="w-[520px]"
                clearable
                :placeholder="searchPlaceholder"
                type="search"
                @focus="showPopConfirm = false"
              />
            </template>
          </FlexRow>
          <Table
            auto-resize
            class="mt-[16px] w-full build-table"
            :data="buildList"
            :pagination="count > 0 ? pagination : null"
            :row-config="{
              isHover: true,
              isCurrent: true,
            }"
            :settings="settings"
            :show-settings="true"
            :sort-config="sortConfig"
            sync-resize
            :tooltip-config="tooltipConfig"
            @page-limit-change="pageSizeChange"
            @page-value-change="pageChange"
            @setting-change="handleSettingChange"
          >
            <template #empty>
              <TableException
                :type="curExceptionType"
                @clear="handleClearFilters"
                @refresh="fetchBuildList"
              >
              </TableException>
            </template>
            <TableColumn
              field="buildNum"
              fixed="left"
              :label="$t('构建号')"
              show-overflow="tooltip"
              :width="100"
            >
              <template #default="{ row }">
                <div
                  class="cursor-pointer flex items-center"
                  @click.stop="handleOpenBuildLog(row)"
                >
                  <span
                    v-if="row.buildNum"
                    :class="[getColor(row.status)]"
                  >
                    {{ `#${row.buildNum}` }}
                  </span>
                  <span v-else>--</span>
                  <StatusIcon
                    v-if="isRunning(row.status)"
                    class="ml-[6px]"
                    hide-text
                    pending
                  />
                </div>
              </template>
            </TableColumn>
            <!-- 已删除的构建配置仍会回显名称；历史未关联记录为空 -->
            <TableColumn
              v-if="supportsMultiBuildConfig"
              field="buildConfigName"
              :label="$t('构建配置')"
              show-overflow="tooltip"
              :width="140"
            >
              <template #default="{ row }">
                {{ row.buildConfigName || '--' }}
              </template>
            </TableColumn>
            <TableColumn
              field="sourceMaterial"
              :label="$t('源材料')"
              show-overflow="tooltip"
              :width="200"
            >
              <template #default="{ row }">
                <div
                  v-if="row.sourceMaterial"
                  class="flex min-w-0 max-w-full items-center"
                >
                  <!-- 与蓝盾一致：分支 / Tag / CommitID 都用分支图标标修订，短哈希另用 commit 图标 -->
                  <span class="bkms-icon bkms-icon-branchs mr-[5px] shrink-0"></span>
                  <span class="truncate">{{ row.sourceMaterial.revision }}</span>
                  <span class="bkms-icon bkms-icon-commit mx-[5px] shrink-0 text-[18px]"></span>
                  <Button
                    class="shrink-0"
                    :disabled="!row.sourceMaterial.commitID"
                    text
                    theme="primary"
                    @click.stop="handleToCommit(row.sourceMaterial.commitUrl)"
                  >
                    {{ row.sourceMaterial.commitID.slice(0, 8) }}
                  </Button>
                </div>
                <span v-else>--</span>
              </template>
            </TableColumn>
            <TableColumn
              field="creator"
              :label="$t('触发人')"
              show-overflow="tooltip"
              :width="120"
            >
              <template #default="{ row }">
                <UserDisplay
                  class="text-[12px]"
                  :value="row?.creator"
                />
              </template>
            </TableColumn>
            <TableColumn
              field="createAt"
              :label="$t('构建开始时间')"
              show-overflow="tooltip"
              sortable
              :width="180"
            >
            </TableColumn>
            <TableColumn
              field="updatedAt"
              :label="$t('构建结束时间')"
              show-overflow="tooltip"
              sortable
              :width="180"
            >
            </TableColumn>
            <TableColumn
              field="constructionTime"
              :label="$t('构建耗时')"
              show-overflow="tooltip"
              sortable
              :width="120"
            >
              <template #default="{ row }">
                {{ row?.constructionTime || '--' }}
              </template>
            </TableColumn>
            <TableColumn
              field="products"
              :label="$t('制品')"
              :min-width="200"
              show-overflow="tooltip"
            >
              <template #default="{ row }">
                <HoverCopy
                  :copy-value="row?.products"
                  :text="row?.products"
                />
              </template>
            </TableColumn>
          </Table>
        </div>
      </Skeleton>
    </div>

    <!-- Helm、Agones 沿用原有的构建配置侧栏 -->
    <HelmBuildConfigSideslider
      v-if="isHelmLike"
      :data="helmBuildConfigData"
      :is-show="showBuilderSideslider"
      @close="showBuilderSideslider = false"
      @update="handleBuildConfigUpdate"
    />

    <ViewBuildLog
      v-model:visible="showBuildLog"
      :build-info="buildLogInfo"
    />
  </div>
</template>

<script lang="ts" setup>
  import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';

  import { type ISettings, Table, TableColumn } from '@blueking/table';
  import { useDebounce } from '@vueuse/core';
  import { Alert, Button, Form, Input, Message, Popover } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { type BuildRecordOutputObj } from '~/@types/v1/builds';
  import { type BuildConfigProfile, BuildConfigsService } from '~/api/modules/build-configs';
  import { BuildsService } from '~/api/modules/v1';
  import { type RevisionType, revisionRequestFields, sourceMaterialText } from '~/components/code-revision/revision';
  import Layout from '~/components/skeleton/skeleton-layout';
  import { isHelmLikeAppType } from '~/composables/app-type';
  import { useAppBuildConfigs } from '~/composables/use-app-build-configs';
  import { useAppRepoRefSelect } from '~/composables/use-app-repo-ref-select';
  import { useErrorHandler } from '~/composables/use-error-handler';
  import useInterval from '~/composables/use-interval';
  import usePageConf from '~/composables/use-page';
  import { useRecommendTag } from '~/composables/use-recommend-tag';
  import useTableEmpty from '~/composables/use-table-empty';
  import useTableSort from '~/composables/use-table-sort';
  import useTime from '~/composables/use-time';
  import BuildConfigSelect from '~/pages/application/components/build-config-select.vue';
  import HelmBuildConfigSideslider from '~/pages/application/detail/base-info/helm/helm-build-config.vue';
  import BuildNodeStatusAlert from '~/pages/application/detail/components/build-node-status-alert.vue';
  import ViewBuildLog from '~/pages/application/detail/components/view-build-log/index.vue';
  import { useAppDetail } from '~/stores/app-detail';

  import { BUILD_TAB_NAMES } from './build-tabs';

  import type { BuildInfo, BuildStatus } from '~/pages/application/detail/components/view-build-log/type';

  import 'tippy.js/dist/tippy.css';
  import 'tippy.js/themes/light.css';

  // 引入国际化
  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const appDetailStore = useAppDetail();
  const { formatDateString, calculateTimeDifference, parseTimeToSeconds } = useTime();
  /** Helm、Agones 沿用原有构建管理交互，不展示多份构建配置。 */
  const isHelmLike = computed(() => isHelmLikeAppType(appDetailStore.appType || appDetailStore.appDetail?.type));
  const {
    buildConfigs,
    buildConfigsLoaded,
    buildConfigsLoadFailed,
    defaultBuildConfig,
    fetchBuildConfigs,
    findBuildConfig,
    supportsMultiBuildConfig,
  } = useAppBuildConfigs();
  /** 流水线和镜像仓库不走共用列表，单独记录是否已有配置。 */
  const otherSourceConfigs = ref<BuildConfigProfile[]>([]);
  const otherSourceConfigsLoaded = ref(false);
  const otherSourceConfigsLoadFailed = ref(false);
  let otherSourceRequest = 0;
  const sourceType = computed(() => appDetailStore.appDetail?.buildConfig?.sourceType);
  const configsLoaded = computed(() =>
    sourceType.value === 'codeRepository' ? buildConfigsLoaded.value : otherSourceConfigsLoaded.value,
  );
  const configsLoadFailed = computed(() =>
    sourceType.value === 'codeRepository' ? buildConfigsLoadFailed.value : otherSourceConfigsLoadFailed.value,
  );
  const currentBuildConfigs = computed(() =>
    sourceType.value === 'codeRepository' ? buildConfigs.value : otherSourceConfigs.value,
  );
  /** 非 Helm 应用确认没有构建配置时，提示前往构建配置并禁止执行构建。列表失败不算没有配置。 */
  const missingBuildConfig = computed(
    () => !isHelmLike.value && configsLoaded.value && !configsLoadFailed.value && !currentBuildConfigs.value.length,
  );
  const { workspaceId, repoAlias, branchSelectRef, prepareBranchAfterMount, resetBranchSelect } = useAppRepoRefSelect(
    () => appDetailStore.appDetail?.buildConfig?.repoBuildConfig?.repoAlias || '',
  );
  // 来自镜像删除页「去配置」跳转时通过 store 瞬态标记（pendingBuilderSource）携带的来源，
  // 用于自动打开构建配置侧栏并默认选中指定来源。标记被消费后即清空，避免重入重复弹出，
  // 同时不影响 helmBuildConfigData 的预选（否则 sourceType 被重置会导致侧栏表单闪烁）
  const lockedBuilderSource = ref<'codeRepository' | 'imageRegistry' | undefined>(undefined);
  const helmBuildConfigData = computed(() => {
    const cfg = appDetailStore.appDetail?.buildConfig;
    if (!cfg || !lockedBuilderSource.value) return cfg;
    return { ...cfg, sourceType: lockedBuilderSource.value };
  });
  const { start, stop } = useInterval(fetchBuildList, 10000); // 轮询
  const { sortMethod } = useTableSort<BuildRecordOutputObj>();

  type BuildListType = {
    activeRowIndex: number;
    buildConfigID: string;
    buildConfigName: string;
    buildInfo: BuildInfo;
    buildNum: string;
    constructionTime: string;
    createAt: string;
    creator: string;
    pipeline: string;
    pipelineBuildID: string;
    products: string;
    sourceMaterial: null | {
      commitID: string;
      commitUrl: string;
      revision: string;
      revisionType?: string;
    };
    status: string;
    updatedAt: string;
  };
  type statusType = 'FAILED' | 'RUNNING' | 'SUCCEED' | 'UNKNOWN';
  const statusColor: Record<statusType, string> = {
    RUNNING: 'text-bkms-brand-3',
    SUCCEED: 'text-bkms-success-2',
    FAILED: 'text-bkms-danger-2',
    UNKNOWN: 'text-bkms-warning-alt',
  };
  const failedStatus = ['failed', 'pollingBroken'];

  /** 从构建记录提取日志侧滑所需信息，fallback 用于接口字段暂未返回时兜底。 */
  function createBuildInfo(record: BuildRecordOutputObj, fallback: Partial<BuildInfo> = {}): BuildInfo {
    const artifact = record.artifact || '';
    const tagSeparatorIndex = artifact.lastIndexOf(':');
    const artifactTag = tagSeparatorIndex > artifact.lastIndexOf('/') ? artifact.slice(tagSeparatorIndex + 1) : '';
    return {
      buildID: record.buildID || fallback.buildID || '',
      imageTag: record.params?.BKMS_IMAGE_TAG || artifactTag || fallback.imageTag || '',
      operator: record.operator || fallback.operator || '',
      pipelineID: record.pipelineID || fallback.pipelineID || '',
      revision: record.revision || fallback.revision || '',
      revisionType: record.revisionType || fallback.revisionType,
      status: record.status ? normalizeBuildStatus(record.status) : fallback.status || 'warning',
    };
  }

  /** 将接口构建状态收窄为构建日志组件支持的状态。 */
  function normalizeBuildStatus(status?: string): BuildStatus {
    if (status === 'failed' || status === 'pollingBroken' || status === 'running' || status === 'success') {
      return status;
    }
    return 'warning';
  }

  /**
   * 表格 tooltip 配置
   * - 仅对 sourceMaterial 列生效
   * - 仅在单元格内容溢出（scrollWidth > clientWidth）时显示 tooltip
   */
  const tooltipConfig = {
    contentMethod: ({ cell, column, row }: { cell: HTMLElement; column: { field: string }; row: BuildListType }) => {
      const overflowElement = cell.children[0] as HTMLElement | undefined;
      // 自定义内容会强制显示 tooltip，未溢出时需返回 undefined 以保留组件默认行为
      if (
        column.field !== 'sourceMaterial' ||
        !row.sourceMaterial ||
        !overflowElement ||
        overflowElement.scrollWidth <= overflowElement.clientWidth
      ) {
        return undefined;
      }
      // 返回自定义 tooltip 内容：版本号 + commitID 前 8 位
      return sourceMaterialText(row.sourceMaterial);
    },
  };

  // 获取状态颜色
  function getColor(status: string) {
    if (status === 'running') return statusColor.RUNNING;
    if (status === 'success') return statusColor.SUCCEED;
    if (failedStatus.includes(status)) return statusColor.FAILED;
    return statusColor.UNKNOWN;
  }
  // 是否运行中
  function isRunning(status: string) {
    return status === 'running';
  }

  const buildList = ref<BuildListType[]>([]);
  // 分页数据
  // const pagination = ref({ count: 0, limit: 10, current: 1 });
  const count = ref(0);
  const { pagination, pageChange, pageSizeChange, handleResetPage } = usePageConf(
    buildList,
    {
      current: 1,
      limit: 10,
      remote: true,
      onPageChange: fetchBuildList,
      onPageSizeChange: fetchBuildList,
    },
    count,
  );

  const searchValue = ref('');
  // 只有支持且存在多份构建配置时，搜索提示才包含构建配置
  const searchPlaceholder = computed(() =>
    supportsMultiBuildConfig.value ? t('搜索构建配置、制品、触发人') : t('搜索制品、触发人'),
  );
  const debounceSearch = useDebounce(searchValue, 300);
  const { setTypeToError, clearErrorType, curExceptionType } = useTableEmpty({
    filters: [searchValue],
  });

  // 执行操作相关的表单数据
  const isBuildFieldRequired = computed(() => appDetailStore.appDetail?.buildConfig?.pipelineBuildConfig === null);
  // 自定义蓝盾流水线不展示代码来源，表单保持原来的代码分支
  const showCodeSource = computed(() => appDetailStore.appDetail?.buildConfig?.sourceType !== 'pipeline');
  // 源码构建走工作空间内置流水线；自定义流水线和镜像仓库来源不使用绑定的构建机
  const usesBuiltinPipeline = computed(() => appDetailStore.appDetail?.buildConfig?.sourceType === 'codeRepository');
  const defaultRevision = ref('');
  const formData = ref<{
    buildConfigID: string;
    revision: string;
    revisionType: RevisionType;
    tag: string;
  }>({
    buildConfigID: '',
    revision: '',
    revisionType: 'branch',
    tag: '',
  });
  /** 本次执行构建使用的构建配置；未选择时交给后端使用默认配置。 */
  function selectedBuildConfigID() {
    return supportsMultiBuildConfig.value ? formData.value.buildConfigID || defaultBuildConfig.value?.id || '' : '';
  }
  /** 所选构建配置的默认分支；未选中时回落到应用默认配置的分支。 */
  function selectedDefaultBranch(configID = selectedBuildConfigID()) {
    return findBuildConfig(configID)?.repoBuildConfig?.defaultBranch || getDefaultBranch();
  }
  const rules = {
    tag: [
      {
        validator: (value: string) => value.length,
        message: t('tag不能为空'),
        trigger: 'blur',
      },
    ],
  };

  const executeFormRef = ref<InstanceType<typeof Form>>();

  // 源码执行
  const showPopConfirm = ref<boolean>(false);

  // 构建日志侧滑
  const showBuildLog = ref<boolean>(false);
  // 仅跟踪通过“确认”新建的构建，打开历史日志时不持续同步状态。
  const shouldTrackCreatedBuildStatus = ref(false);
  const buildLogInfo = ref<BuildInfo>({
    buildID: '',
    imageTag: '',
    operator: '',
    pipelineID: '',
    revision: '',
    status: 'running',
  });
  // 推荐版本号（模板展示用）
  const recommendTag = ref('');
  // 获取推荐版本号
  const { getDefaultBranch, fetchRecommendTag } = useRecommendTag(
    () => ({
      buildConfigID: selectedBuildConfigID(),
      revisionType: formData.value.revisionType,
      revision: formData.value.revision,
    }),
    {
      manualFetchOnly: computed(() => !repoAlias.value),
      onRecommend: tag => {
        if (!showPopConfirm.value) return;
        formData.value.tag = tag;
        recommendTag.value = tag;
      },
    },
  );

  /** 切换执行构建所用的构建配置后，按该配置的默认分支重算推荐版本号。 */
  async function handleExecuteBuildConfigChange() {
    defaultRevision.value = selectedDefaultBranch();
    // 直接换成新配置的默认分支，避免先清空再回填时分支字段闪出必填校验
    formData.value.revision = defaultRevision.value;
    formData.value.revisionType = 'branch';
    formData.value.tag = '';
    recommendTag.value = '';
    await prepareBranchAfterMount(defaultRevision.value);
    await fetchRecommendTag();
  }

  /** 来源或修订确认后重算推荐版本号，包括用户改过的版本号 */
  function handleRevisionConfirm() {
    fetchRecommendTag();
  }

  function resetExecuteForm(preferredID = defaultBuildConfig.value?.id || '') {
    // 在 Popover 挂载前同步写入完整初始值，避免异步刷新配置期间先展示旧表单再被清空。
    defaultRevision.value = selectedDefaultBranch(preferredID);
    formData.value = {
      buildConfigID: supportsMultiBuildConfig.value ? preferredID : '',
      revision: defaultRevision.value,
      revisionType: 'branch',
      tag: '',
    };
    recommendTag.value = '';
  }

  // 打开：复位表单并回填默认分支；关闭：收起分支下拉
  watch(showPopConfirm, async visible => {
    if (!visible) {
      resetBranchSelect();
      return;
    }
    // 先同步复位，避免 Popover 复用内容时先展示上一次的表单值。
    resetExecuteForm();
    // 打开前刷新配置列表，避免刚新增或切换默认配置后仍用旧列表。
    await fetchBuildConfigs();
    if (!showPopConfirm.value) return;
    // 配置列表可能已刷新，使用最新默认配置重新计算一次初始值；不会经过空值中间态。
    resetExecuteForm();
    await prepareBranchAfterMount(defaultRevision.value);
    // 流水线模式无 repoAlias，prepare 不会触发 branch-commit，需主动拉取推荐版本号
    if (!repoAlias.value) {
      await fetchRecommendTag();
    }
    executeFormRef.value?.clearValidate?.();
  });

  const isLoading = ref<boolean>(false);
  // 获取构建列表。keyword 由后端按构建配置名称、制品地址、触发人模糊匹配并分页返回。
  async function fetchBuildList() {
    if (!appDetailStore.appID) return;

    const res = await BuildsService.listBuildRecords(
      {
        appID: appDetailStore.appID,
        page: pagination.value.current,
        pageSize: pagination.value.limit,
        keyword: debounceSearch.value,
      },
      { validateCode: false },
    )
      .then(data => {
        clearErrorType();
        return data;
      })
      .catch(() => {
        setTypeToError();
        return { count: 0, results: [] };
      });
    count.value = Number(res.count);
    buildList.value = (res?.results ?? []).map((item: BuildRecordOutputObj, index): BuildListType => ({
      activeRowIndex: index,
      buildConfigID: item.buildConfigID || '',
      buildConfigName: item.buildConfigName || '',
      buildInfo: createBuildInfo(item),
      buildNum: item.num || '',
      sourceMaterial: item.extras?.BK_CI_GIT_REPO_URL
        ? {
            revision: item.revision || '',
            revisionType: item.revisionType || 'branch',
            commitID: item.commitID || '',
            commitUrl: `${item.extras.BK_CI_GIT_REPO_URL.replace(/\.git$/, '')}/commit/${item.extras?.BK_CI_GIT_REPO_HEAD_COMMIT_ID}`,
          }
        : null,
      creator: item.operator || '',
      createAt: item.startedAt ? formatDateString(item.startedAt) : '--',
      updatedAt:
        item.endedAt && !isRunning(item.status ?? '') && String(item.endedAt) !== '0001-01-01T00:00:00Z'
          ? formatDateString(item.endedAt)
          : '--',
      constructionTime: calculateTimeDifference(String(item.startedAt), String(item.endedAt)),
      products: item.artifact || '',
      status: item.status || '',
      pipeline: item.pipelineID || '',
      pipelineBuildID: item.buildID || '',
    }));
    await syncCurrentBuildLogInfo(res?.results ?? []);
  }

  async function handleExecuteSource() {
    const validate = await executeFormRef.value?.validate().catch(() => false);
    // 校验期间切到镜像仓库时也不能继续发起构建
    if (!validate || isImageRegistry.value) return;
    isLoading.value = true;

    const buildConfigID = selectedBuildConfigID();
    const result = await BuildsService.createBuild(
      {
        appID: appDetailStore.appID,
        ...(buildConfigID ? { buildConfigID } : {}),
        imageTag: formData.value.tag,
        ...revisionRequestFields(showCodeSource.value, formData.value.revisionType, formData.value.revision),
      },
      { interceptorErr: false },
    )
      .then(record => {
        Message({
          theme: 'success',
          message: t('操作成功'),
        });
        // API 成功后再写入构建信息，保证侧滑打开时已有 buildID 可拉取日志
        buildLogInfo.value = createBuildInfo(record);
        return true;
      })
      .catch(err => {
        const { handleError } = useErrorHandler();
        handleError(err.error ?? err, 409, {
          theme: 'error',
          message: t('构建失败，已有应用构建任务进行中'),
        });
        return false;
      });
    isLoading.value = false;

    // 仅成功时关闭「执行构建」弹窗，再打开「构建日志」侧滑，避免两者叠在一起
    if (result) {
      shouldTrackCreatedBuildStatus.value = true;
      showPopConfirm.value = false;
      await nextTick();
      showBuildLog.value = true;
      // 点击构建重新开启轮询
      stop();
      await fetchBuildList();
      start();
    }
  }

  // 执行流水线
  // const showPipelineConfig = ref(false);
  // const params = ref<Record<string, string|number>>({});
  // function handleBeforeExecutePipeline() {
  //   if (builderType.value === 'source') return;

  //   params.value = appDetail.value?.builder.pipeline.params || {};
  //   showPipelineConfig.value = true;
  // }
  // 跳转到commit地址
  function handleToCommit(url: string) {
    if (url) window.open(url, '_blank');
  }

  /** 使用构建列表轮询结果同步当前日志侧滑的构建信息。 */
  async function syncCurrentBuildLogInfo(records: BuildRecordOutputObj[]) {
    const appID = appDetailStore.appID;
    const buildID = buildLogInfo.value.buildID;
    if (!shouldTrackCreatedBuildStatus.value || !showBuildLog.value || !appID || !buildID) return;

    let currentRecord = records.find(item => item.buildID === buildID);
    // 搜索或分页可能使当前构建不在表格结果中；构建中时额外从最新记录中查找。
    if (!currentRecord && buildLogInfo.value.status === 'running') {
      const result = await BuildsService.listBuildRecords({
        appID,
        page: 1,
        pageSize: 100,
      }).catch(() => null);
      currentRecord = result?.results?.find(item => item.buildID === buildID);
    }

    if (currentRecord && appID === appDetailStore.appID && buildID === buildLogInfo.value.buildID) {
      buildLogInfo.value = createBuildInfo(currentRecord, buildLogInfo.value);
      const terminalStatuses = ['canceled', 'failed', 'pollingBroken', 'pollingTimeout', 'success'];
      if (currentRecord.status && terminalStatuses.includes(currentRecord.status)) {
        shouldTrackCreatedBuildStatus.value = false;
      }
    }
  }

  const settings = reactive({
    checked: [
      'buildNum',
      'buildConfigName',
      'sourceMaterial',
      'creator',
      'createAt',
      'updatedAt',
      'constructionTime',
      'products',
    ],
    disabled: ['buildNum'],
    size: 'small',
  });

  const sortConfig = ref({
    multiple: false,
    trigger: 'cell',
    sortMethod: ({
      data,
      sortList,
    }: {
      data: BuildRecordOutputObj[];
      sortList: {
        field: string;
        order: 'asc' | 'desc';
      }[];
    }) =>
      sortMethod(
        { data, sortList },
        (itemA, itemB) => parseTimeToSeconds(itemA as string) - parseTimeToSeconds(itemB as string),
      ),
  });

  function handleSettingChange(data: ISettings) {
    settings.size = data.size as string;
  }

  // 应用详情
  const loading = ref(false);

  // 判断是否为镜像仓库来源
  const isImageRegistry = computed(() => {
    return appDetailStore.appDetail?.buildConfig?.sourceType === 'imageRegistry';
  });

  /** 流水线和镜像仓库不加载共用配置列表，构建记录页单独确认是否已有配置。 */
  async function fetchOtherSourceConfigs() {
    const serial = ++otherSourceRequest;
    otherSourceConfigsLoaded.value = false;
    otherSourceConfigsLoadFailed.value = false;
    otherSourceConfigs.value = [];
    if (isHelmLike.value || sourceType.value === 'codeRepository' || !appDetailStore.appID) {
      otherSourceConfigsLoaded.value = true;
      return;
    }
    const items = await BuildConfigsService.list({ appID: appDetailStore.appID }).catch(() => null);
    if (serial !== otherSourceRequest) return;
    otherSourceConfigsLoadFailed.value = items === null;
    otherSourceConfigs.value = Array.isArray(items) ? items : [];
    otherSourceConfigsLoaded.value = true;
  }

  /** 切到构建配置 Tab，方便没有配置时去新建。 */
  function goBuildConfigs() {
    router.replace({ query: { ...route.query, activeTab: BUILD_TAB_NAMES.configs } });
  }

  watch(
    [() => appDetailStore.appID, sourceType, isHelmLike],
    () => {
      void fetchOtherSourceConfigs();
    },
    { immediate: true },
  );

  // 清除搜索并重新拉取列表
  function handleClearFilters() {
    searchValue.value = '';
    fetchBuildList();
  }

  // 打开构建日志侧滑
  function handleOpenBuildLog(row: BuildListType) {
    shouldTrackCreatedBuildStatus.value = false;
    buildLogInfo.value = { ...row.buildInfo };
    showBuildLog.value = true;
  }

  watch(showBuildLog, visible => {
    if (!visible) shouldTrackCreatedBuildStatus.value = false;
  });

  // 搜索（防抖）
  watch(debounceSearch, () => {
    handleResetPage();
    fetchBuildList();
  });

  /** 配置列表变化后，让执行构建回到仍然存在的默认配置。 */
  watch(buildConfigs, () => {
    if (!supportsMultiBuildConfig.value) {
      formData.value.buildConfigID = '';
      return;
    }
    if (!formData.value.buildConfigID || !findBuildConfig(formData.value.buildConfigID)) {
      formData.value.buildConfigID = defaultBuildConfig.value?.id || '';
    }
  });

  // app变化时，重新获取列表
  watch(
    () => appDetailStore.appID,
    async () => {
      await fetchBuildList();
      if (buildList.value.length) {
        start();
      }
      showPopConfirm.value = false;
    },
    { immediate: true },
  );

  onBeforeUnmount(() => {
    stop();
  });

  // Helm、Agones 的编辑构建配置侧栏
  const showBuilderSideslider = ref(false);

  /**
   * 打开编辑构建配置侧栏
   * appDetail 已由 detail.vue 的 detailLoading 保证就绪，直接读取 buildConfig 作为编辑初始值
   */
  function handleBeforeEditBuilder() {
    showPopConfirm.value = false; // 关闭执行构建的 Popover
    showBuilderSideslider.value = true;
  }

  // 从镜像删除页「去配置」跳转过来时（通过 store 的瞬态标记 pendingBuilderSource 携带来源），
  // 自动打开编辑构建配置侧栏。非 Helm 应用由外层 Tab 处理这个标记。
  watch(
    [() => appDetailStore.pendingBuilderSource, () => appDetailStore.appDetail],
    ([source, detail]) => {
      if (!isHelmLike.value || !detail || (source !== 'imageRegistry' && source !== 'codeRepository')) return;
      // 侧栏要在挂载后使用最新详情初始化，跳转标记只消费一次
      appDetailStore.consumePendingBuilderSource();
      lockedBuilderSource.value = source;
      nextTick(handleBeforeEditBuilder);
    },
    { immediate: true },
  );

  // 侧栏关闭后重置锁定的来源，避免影响后续手动打开时默认不选来源
  watch(showBuilderSideslider, isShow => {
    if (!isShow) lockedBuilderSource.value = undefined;
  });

  // 侧栏保存后都要刷新应用来源和构建记录
  async function handleBuildConfigUpdate() {
    showBuilderSideslider.value = false;
    await Promise.all([appDetailStore.fetchAppDetail(), fetchBuildList()]);
  }
</script>

<style lang="postcss" scoped>
  /* 隐藏setting Tab的滚动条 */
  .action-tab-wrapper {
    overflow-y: auto !important;
  }

  :deep(.build-table) {
    ::-webkit-scrollbar {
      height: 8px !important;
    }

    .vxe-cell--sort {
      height: 20px;
      padding: 0 3px;
    }
  }
</style>
