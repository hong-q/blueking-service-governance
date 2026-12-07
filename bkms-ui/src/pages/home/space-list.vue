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
  <div class="bg-[url(/home-bg.png)] bg-repeat-x flex justify-center">
    <div class="min-w-[1366px] max-w-[1600px] w-full mt-[24px]">
      <div class="flex items-start justify-end info-panel">
        <div class="flex items-center h-[80px] w-[400px]">
          <div class="flex-1 h-full rounded-bkms-card relative flex flex-col">
            <div class="relative flex-1 flex items-center justify-around bkms-text-inverse">
              <div
                v-for="item in enabledSpaceStatisticsList"
                :key="item.key"
                class="flex flex-col items-center"
              >
                <span class="text-[14px] text-align-center">{{ item.label }}</span>
                <span class="font-black text-[24px] text-align-center">{{ item.value }}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <Skeleton
        class="p-[24px] shadow-md"
        :loading="skeletonLoading"
      >
        <template #loading>
          <FlexRow>
            <template #left>
              <Layout.shape :width="110" />
            </template>
            <template #right>
              <div class="flex">
                <Layout.shape
                  class="mr-[10px]"
                  :width="176"
                />
                <Layout.shape :width="400" />
              </div>
            </template>
          </FlexRow>
          <Layout.table class="mt-[10px]" />
        </template>
        <div class="rounded-bkms-card p-[24px] bkms-bg-card shadow-md">
          <FlexRow>
            <template #left>
              <Button
                theme="primary"
                @click="isShowCreateSpace = true"
              >
                {{ $t('新建空间') }}
              </Button>
            </template>
            <template #right>
              <div class="flex">
                <Tab
                  v-model:active="spaceStore.statusTab"
                  class="mr-[10px]"
                  :tabs="tabList"
                >
                </Tab>
                <SearchSelect
                  v-model="searchValue"
                  class="w-[520px] bkms-bg-card relative z-[100]"
                  :data="spaceSearchData"
                  :placeholder="
                    createPlaceholder({
                      type: 'searchSelect',
                      labels: ['空间 ID', '空间名称'],
                    })
                  "
                  unique-select
                  value-behavior="need-key"
                >
                </SearchSelect>
              </div>
            </template>
          </FlexRow>
          <Table
            class="mt-[16px] w-full"
            :data="curPageData"
            :max-height="maxHeight"
            :pagination="pagination"
            :row-config="{
              isHover: true,
              isCurrent: true,
            }"
            :row-height="56"
            :sort-config="sortConfig"
          >
            <template #empty>
              <TableException
                :type="curExceptionType"
                @clear="handleClearFilters"
                @refresh="getWorkspaceList"
              >
              </TableException>
            </template>
            <TableColumn
              field="name"
              :label="$t('空间名称(ID)')"
              show-overflow="tooltip"
              :width="200"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <div class="leading-[20px]">
                  <Button
                    v-bk-tooltips="{
                      disabled: row?.state === spaceStore.spaceState.Ready,
                      content: workspaceAccessTip(row?.state),
                    }"
                    :disabled="row?.state !== spaceStore.spaceState.Ready"
                    text
                    theme="primary"
                    @click="handleChangeSpace(row)"
                  >
                    {{ row.displayName }}
                  </Button>
                  <div class="text-bkms-navy-4">{{ row.id || '--' }}</div>
                </div>
              </template>
            </TableColumn>
            <TableColumn
              field="description"
              :label="$t('空间描述')"
              :min-width="130"
              show-overflow="tooltip"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                {{ row.description || '--' }}
              </template>
            </TableColumn>
            <TableColumn
              v-if="frontendFeaturesStore.enableMultiTenantMode"
              field="tenantID"
              :label="$t('租户 ID')"
              :min-width="140"
              show-overflow="tooltip"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj & { tenantID?: string } }">
                {{ row.tenantID || '--' }}
              </template>
            </TableColumn>
            <TableColumn
              field="app"
              :label="$t('应用')"
              show-overflow="tooltip"
              :width="isEnglish ? 100 : 60"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <template v-if="row.id && workspaceStaticData?.[row.id]?.appCount">
                  <Button
                    :disabled="row?.state !== spaceStore.spaceState.Ready"
                    text
                    theme="primary"
                    @click="handleChangeSpace(row)"
                  >
                    {{ workspaceStaticData?.[row.id].appCount }}
                  </Button>
                </template>
                <span v-else>--</span>
              </template>
            </TableColumn>
            <TableColumn
              field="env"
              :label="$t('环境')"
              show-overflow="tooltip"
              :width="isEnglish ? 110 : 60"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <template v-if="row.id && workspaceStaticData?.[row.id]?.envCount">
                  <Button
                    :disabled="row?.state !== spaceStore.spaceState.Ready"
                    text
                    theme="primary"
                    @click="handleChangeSpace(row, 'env')"
                  >
                    {{ workspaceStaticData?.[row.id].envCount }}
                  </Button>
                </template>
                <span v-else>--</span>
              </template>
            </TableColumn>
            <TableColumn
              field="state"
              :label="$t('状态')"
              show-overflow="tooltip"
              width="220"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <span
                  v-if="row?.state === spaceStore.spaceState.Processing"
                  v-bk-tooltips="{ content: $t('空间还在初始化，完成后即可进入') }"
                  class="inline-flex items-center"
                >
                  <SvgIcon
                    class="mr-[4px] shrink-0"
                    height="14px"
                    icon="bkms-icon-loading"
                    width="14px"
                  />
                  {{ $t('初始化中') }}
                </span>
                <div
                  v-else
                  class="flex items-center"
                >
                  <Switcher
                    :before-change="() => handleChangeStatus(row)"
                    theme="primary"
                    :value="row?.state === spaceStore.spaceState.Ready"
                  />
                  <span
                    class="ml-[10px] cursor-pointer"
                    @click="handleChangeStatus(row)"
                  >
                    {{ row?.state === spaceStore.spaceState.Ready ? $t('启用中') : $t('已停用') }}
                  </span>
                  <Button
                    v-if="showStopLinkedProjects(row)"
                    class="ml-[12px]"
                    text
                    theme="primary"
                    @click="handleStopLinkedProjects(row)"
                  >
                    {{ $t('停用关联项目') }}
                  </Button>
                </div>
              </template>
            </TableColumn>
            <TableColumn
              field="creator"
              :label="$t('创建者')"
              show-overflow="tooltip"
              width="110"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <UserDisplay :value="row.creator" />
              </template>
            </TableColumn>
            <TableColumn
              field="updater"
              :label="$t('更新者')"
              show-overflow="tooltip"
              width="110"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                <UserDisplay :value="row.updater" />
              </template>
            </TableColumn>
            <TableColumn
              field="updatedAt"
              :label="$t('更新时间')"
              show-overflow="tooltip"
              sortable
              :width="200"
            >
              <template #default="{ row }: { row: WorkspaceInfoOutputObj }">
                {{ filterTimeFormat(row?.updatedAt || '') || '--' }}
              </template>
            </TableColumn>
          </Table>
        </div>
      </Skeleton>
    </div>

    <!-- 新增/编辑团队空间 -->
    <TeamSpace
      v-model:is-show="isShowCreateSpace"
      @confirm="getWorkspaceList"
    />
    <WorkspaceStateDialog
      v-model:is-show="isShowStateDialog"
      :mode="stateDialogMode"
      :workspace="stateDialogWorkspace"
      @done="getWorkspaceList"
    />
  </div>
</template>
<script setup lang="ts">
  import { computed, onMounted, ref, watch } from 'vue';

  import { Table, TableColumn } from '@blueking/table';
  import { useDebounce } from '@vueuse/core';
  import { Button, SearchSelect, Switcher } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { useRouter } from 'vue-router';
  import { WorkspaceService } from '~/api/modules/v1';
  import { filterTimeFormat } from '~/common/util';
  import Layout from '~/components/skeleton/skeleton-layout';
  import WorkspaceStateDialog from '~/components/workspace-state-dialog.vue';
  import { useLanguage } from '~/composables/use-language';
  import { useSearchPlaceholder } from '~/composables/use-search-placeholder';
  import useTableEmpty from '~/composables/use-table-empty';
  import useDynamicsHeight from '~/composables/use-table-height';
  import { useFrontendFeaturesStore } from '~/stores/frontend-features';
  import { useSpaceStore } from '~/stores/space';

  import TeamSpace from './team-space.vue';
  import { useProcessingWorkspacePoll } from './use-processing-workspace-poll';

  import type { ISearchValue } from 'bkui-vue/lib/search-select/utils';
  import type {
    UserStatisticsOutputObj,
    UserWorkspaceStatisticsOutputObj,
    WorkspaceInfoOutputObj,
  } from '~/@types/v1/workspace';
  const { t } = useI18n();
  const { isEnglish } = useLanguage();
  const { createPlaceholder } = useSearchPlaceholder();
  const router = useRouter();
  const frontendFeaturesStore = useFrontendFeaturesStore();
  const spaceStore = useSpaceStore();
  const { maxHeight } = useDynamicsHeight(160, ['.bk-navigation-header', '.info-panel']);

  const skeletonLoading = ref(false);
  // 分页数据
  const pagination = ref({ count: 0, limit: 20, current: 1 });
  const sortConfig = ref({
    multiple: false,
    trigger: 'cell',
  });

  // 空间搜索配置
  const spaceSearchData = ref([
    {
      name: t('空间 ID'),
      id: t('空间 ID'),
      placeholder: t('空间 ID'),
    },
    {
      name: t('空间名称'),
      id: t('空间名称'),
      placeholder: t('空间名称'),
    },
  ]);
  const searchValue = ref<ISearchValue[]>([]);
  const { setTypeToError, clearErrorType, curExceptionType } = useTableEmpty({
    filters: searchValue,
  });
  // 空间搜索
  const searchKey = ref('');
  const debounceSearch = useDebounce(searchKey, 300);

  const tabList = ref([
    { name: '', label: t('全部') },
    { name: spaceStore.spaceState.Ready, label: t('启用中') },
    { name: spaceStore.spaceState.Disabled, label: t('已停用') },
  ]);

  // 是否显示新建空间
  const isShowCreateSpace = ref(false);

  // 空间筛选。「启用中」同时包含初始化中的空间，并排在前面。
  const curPageData = computed<WorkspaceInfoOutputObj[]>(() => {
    const { Ready, Processing } = spaceStore.spaceState;
    const tab = spaceStore.statusTab;
    const filtered = spaceStore.list.filter(item => {
      if (!tab) return true;
      if (tab === Ready) return item.state === Ready || item.state === Processing;
      return item.state === tab;
    });
    if (tab !== Ready) return filtered;
    return filtered.slice().sort((left, right) => {
      const rank = (state?: string) => (state === Processing ? 0 : 1);
      return rank(left.state) - rank(right.state);
    });
  });

  function workspaceAccessTip(state?: string) {
    if (state === spaceStore.spaceState.Processing) return t('空间还在初始化，完成后即可进入');
    return t('停用的空间无法访问');
  }

  // 启用中空间的统计数据
  const enabledSpaceStatistics = computed(() => {
    const enabledSpaces = spaceStore.list.filter(item => item.state === spaceStore.spaceState.Ready);

    // 计算启用中空间的应用、环境总数
    let totalAppCount = 0;
    let totalEnvCount = 0;

    enabledSpaces.forEach(space => {
      if (!space.id) return;
      const spaceData = workspaceStaticData.value?.[space.id];
      if (spaceData) {
        totalAppCount += Number(spaceData.appCount) || 0;
        totalEnvCount += Number(spaceData.envCount) || 0;
      }
    });

    return {
      spaceCount: enabledSpaces.length,
      appCount: totalAppCount,
      envCount: totalEnvCount,
    };
  });

  const enabledSpaceStatisticsList = computed(() => [
    {
      key: 'space',
      label: t('空间'),
      value: enabledSpaceStatistics.value.spaceCount,
    },
    {
      key: 'app',
      label: t('应用'),
      value: enabledSpaceStatistics.value.appCount || '--',
    },
    {
      key: 'env',
      label: t('环境'),
      value: enabledSpaceStatistics.value.envCount || '--',
    },
  ]);

  // 获取空间列表
  async function getWorkspaceList() {
    try {
      await spaceStore.refreshWorkspaceList({
        keyword: debounceSearch.value,
      });
      clearErrorType();
      // 根据当前 tab 状态设置分页总数
      pagination.value.count = curPageData.value.length;
      await refreshLinkedProjectFlags();
    } catch (err) {
      console.error(err);
      setTypeToError();
    }
  }

  useProcessingWorkspacePoll({
    // 轮询走独立刷新：失败时由 store 保留列表、由 poll 吞错续约，避免把表格切到错误空态。
    reload: async () => {
      await spaceStore.refreshWorkspaceList({
        keyword: debounceSearch.value,
      });
      clearErrorType();
      pagination.value.count = curPageData.value.length;
    },
  });

  // 切换空间
  function handleChangeSpace(row: WorkspaceInfoOutputObj, routeName = 'app') {
    // 更新当前空间缓存
    spaceStore.updateCurrentSpace(row.id ?? '');
    // 跳转空间列表
    router.push({
      name: routeName,
      params: {
        space: row.id ?? '',
      },
    });
  }

  // 改变空间状态
  const isShowStateDialog = ref(false);
  const stateDialogWorkspace = ref<WorkspaceInfoOutputObj>();
  const stateDialogMode = ref<'state' | 'stopLinked'>('state');
  // 状态由弹窗提交后刷新列表决定，开关本身不切换
  function handleChangeStatus(row: WorkspaceInfoOutputObj) {
    stateDialogWorkspace.value = { ...row };
    stateDialogMode.value = 'state';
    isShowStateDialog.value = true;
    return false;
  }
  // 清除筛选并搜索
  async function handleClearFilters() {
    searchValue.value = [];
    getWorkspaceList();
  }
  function handleStopLinkedProjects(row: WorkspaceInfoOutputObj) {
    stateDialogWorkspace.value = { ...row };
    stateDialogMode.value = 'stopLinked';
    isShowStateDialog.value = true;
  }

  // 已停用且确实有关联项目才给出补停入口；没有关联项目时只改空间状态
  const spacesWithLinkedProjects = ref<Record<string, boolean>>({});
  let linkedProjectsRequestId = 0;
  async function refreshLinkedProjectFlags() {
    // 入口只针对仍处于 Ready 且支持补停的 bkci/bkmonitor 资源；列表阶段不判断平台管理权限。
    // 请求序号用于丢弃搜索或刷新期间返回的过期结果。
    const requestId = ++linkedProjectsRequestId;
    const disabledSpaces = spaceStore.list.filter(item => item.id && item.state === spaceStore.spaceState.Disabled);
    const next: Record<string, boolean> = {};
    await Promise.all(
      disabledSpaces.map(async space => {
        const id = space.id as string;
        try {
          const resources = await WorkspaceService.listWorkspaceLinkedSystemRes(
            { workspaceID: id },
            { interceptorErr: false },
          );
          // bcs、unsupported 和 inUse 资源不能补停；权限问题在真正调用平台接口时返回。
          next[id] =
            resources?.some(
              resource =>
                resource.system !== 'bcs' &&
                resource.state === 'Ready' &&
                resource.blockedReason !== 'unsupported' &&
                resource.blockedReason !== 'inUse',
            ) ?? false;
        } catch (error) {
          console.error(error);
          // 查不到时保留入口，弹窗里可以重试
          next[id] = true;
        }
      }),
    );
    if (requestId !== linkedProjectsRequestId) return;
    spacesWithLinkedProjects.value = next;
  }
  function showStopLinkedProjects(row: WorkspaceInfoOutputObj) {
    return row.state === spaceStore.spaceState.Disabled && !!row.id && !!spacesWithLinkedProjects.value[row.id];
  }

  // 空间数据统计
  const staticData = ref<UserStatisticsOutputObj>({
    appCount: '',
    envCount: '',
    workspaceCount: '',
    workspaceStatistics: [],
  });
  const workspaceStaticData = computed(() =>
    staticData.value.workspaceStatistics?.reduce<Record<string, UserWorkspaceStatisticsOutputObj>>((pre, item) => {
      if (!item.workspaceID) return pre;
      pre[item.workspaceID] = {
        ...item,
        appCount: item.appCount,
        envCount: item.envCount,
      };
      return pre;
    }, {}),
  );

  async function handleGetUserStatic() {
    staticData.value = await WorkspaceService.getUserStatistics().catch(error => {
      console.error('Failed to get user statistics:', error);
      return {
        appCount: '',
        envCount: '',
        workspaceCount: '',
        workspaceStatistics: [],
      };
    });
  }

  // 搜索（防抖）
  watch(debounceSearch, async () => {
    await getWorkspaceList();
    pagination.value.current = 1;
  });

  // SearchSelect 值变化时同步到 searchKey
  watch(searchValue, newValue => {
    if (newValue && newValue.length > 0 && newValue[0].values && newValue[0].values.length > 0) {
      searchKey.value = newValue[0].values[0].id || '';
    } else {
      searchKey.value = '';
    }
  });

  // 监听 tab 切换，更新分页数据
  watch(
    () => spaceStore.statusTab,
    () => {
      pagination.value.count = curPageData.value.length;
      pagination.value.current = 1;
    },
  );

  onMounted(async () => {
    spaceStore.handleChangeStatusTab('Ready');
    skeletonLoading.value = true;
    await Promise.all([
      // 获取空间列表
      getWorkspaceList(),
      handleGetUserStatic(),
    ]);
    skeletonLoading.value = false;
  });
</script>
