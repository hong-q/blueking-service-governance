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
  <div
    class="image-select-wrapper relative w-full"
    :class="{ 'has-config-badge': !!selectedConfigName }"
  >
    <Select
      ref="selectRef"
      v-model="value"
      :custom-content="supportsMultiBuildConfig"
      :disabled="disabled"
      display-key="tag"
      filterable
      id-key="tag"
      :list="supportsMultiBuildConfig ? [] : displayList"
      :no-data-text="$t('暂无可用镜像')"
      :remote-method="handleImageSearch"
      :scroll-height="supportsMultiBuildConfig ? 300 : undefined"
      :scroll-loading="loading"
      @scroll-end="handleScrollToBottom"
    >
      <!-- 多份构建配置时在下拉中筛选并标出配置；单配置和 Helm 类应用保持原样 -->
      <template v-if="supportsMultiBuildConfig">
        <li
          class="sticky top-[-4px] z-[2] -mt-[4px] mb-[4px] border-0 border-b border-solid bkms-line-light bkms-bg-head px-[12px] py-[8px]"
        >
          <div class="flex max-h-[56px] flex-wrap gap-[4px] overflow-y-auto">
            <button
              v-for="filter in configFilterOptions"
              :key="filter.id"
              :aria-pressed="selectedConfigFilter === filter.id"
              class="image-select-filter max-w-[180px] cursor-pointer truncate rounded-bkms-base border-0 px-[8px] text-[12px] leading-[22px] transition-colors"
              :class="{ 'is-active': selectedConfigFilter === filter.id }"
              :title="filter.name"
              type="button"
              @click="handleSelectConfigFilter(filter.id)"
              @mousedown.prevent
            >
              {{ filter.name }}
            </button>
          </div>
        </li>

        <Select.Option
          v-for="item in displayList"
          :id="item.tag!"
          :key="item.tag"
          :name="item.tag"
        >
          <div class="flex w-full min-w-0 items-center justify-between gap-[8px]">
            <span
              class="truncate"
              :title="item.tag"
              >{{ item.tag }}</span
            >
            <span
              v-if="item.buildConfigName"
              class="max-w-[160px] shrink-0 truncate rounded-bkms-base bg-bkms-neutral-6 px-[6px] text-[11px] leading-[18px] bkms-text-body"
              :title="`${$t('构建配置')}: ${item.buildConfigName}`"
            >
              {{ item.buildConfigName }}
            </span>
            <span
              v-else
              class="shrink-0 text-[11px] leading-[18px] bkms-text-disabled"
            >
              {{ $t('未关联配置') }}
            </span>
          </div>
        </Select.Option>

        <li
          v-if="!loading && displayList.length === 0"
          class="px-[12px] py-[20px] text-center text-[12px] bkms-text-secondary"
          @click.stop
        >
          <template v-if="selectedConfigFilter">
            <span>{{ $t('当前筛选条件下暂无可用镜像') }}</span>
            <Button
              class="ml-[6px]"
              size="small"
              text
              theme="primary"
              @click.stop="handleSelectConfigFilter('')"
              @mousedown.prevent
            >
              {{ $t('查看全部') }}
            </Button>
          </template>
          <span v-else>{{ $t('暂无可用镜像') }}</span>
        </li>
      </template>

      <template #optionRender="{ item }">
        <span>
          {{ item.tag }}
        </span>
      </template>
      <template #extension>
        <SelectBottomAction>
          <SelectBottomActionItem
            v-if="isProductionEnv"
            @click="handleGotoArtifact"
          >
            <span class="bkms-text-body">{{ $t('生产类型环境仅支持部署已晋级的 Tag') }}</span>
            <Share />
            <span>{{ $t('去晋级') }}</span>
          </SelectBottomActionItem>
          <SelectBottomActionItem
            v-else-if="appDetailStore.appDetail?.buildConfig?.sourceType === 'imageRegistry'"
            @click="handleGotoArtifact"
          >
            <Share />
            <span>{{ $t('制品管理') }}</span>
          </SelectBottomActionItem>
          <SelectBottomActionItem
            v-else
            @click="handleGotoBuild"
          >
            <Share />
            <span>{{ $t('去构建') }}</span>
          </SelectBottomActionItem>
        </SelectBottomAction>
      </template>
    </Select>

    <!-- 用 Tag + 配置名覆盖原生输入框文字，输入框的边框和交互态保持不变 -->
    <div
      v-if="selectedConfigName"
      class="pointer-events-none absolute inset-y-0 left-[9px] right-[32px] flex items-center gap-[6px]"
    >
      <span class="min-w-0 truncate text-[12px] leading-[20px] bkms-text-body">{{ value }}</span>
      <span
        class="max-w-[140px] shrink-0 truncate rounded-bkms-base bg-bkms-neutral-6 px-[6px] text-[11px] leading-[18px] bkms-text-body"
      >
        {{ selectedConfigName }}
      </span>
    </div>
  </div>
</template>

<script setup lang="ts">
  import { computed, onScopeDispose, ref, watch } from 'vue';

  import { Button, Select } from 'bkui-vue';
  import { Share } from 'bkui-vue/lib/icon';
  import { debounce } from 'lodash-es';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { type DeployableImageTagOutputObj } from '~/@types/v1/images';
  import { ApiServerService } from '~/api/modules/bkmsserver';
  import { useAppBuildConfigs } from '~/composables/use-app-build-configs';
  import { useAppDetail } from '~/stores/app-detail';
  import { useTrpcDeployStore } from '~/stores/trpc-deploy';

  interface Props {
    disabled?: boolean;
    envName?: string;
    envType?: string;
  }

  const props = withDefaults(defineProps<Props>(), {
    disabled: false,
  });

  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const value = defineModel<string>('value');
  const trpcDeployStore = useTrpcDeployStore();
  const appDetailStore = useAppDetail();
  const { buildConfigs, fetchBuildConfigs, supportsMultiBuildConfig } = useAppBuildConfigs();
  let maxImageListCount: number | undefined = undefined;
  // 搜索、切换应用、环境或构建配置筛选后，只接收当前查询的分页结果，避免旧候选混入列表。
  let imageListRequest = 0;
  /** 已加载镜像 Tag 对应的构建配置名称，切换筛选后仍能回显已选镜像的配置。 */
  const tagConfigNames = new Map<string, string>();

  // 部署版本
  const loading = ref(false);
  const imageKeyword = ref('');
  /** 按构建配置 ID 筛选可部署镜像；空串表示不筛选 */
  const selectedConfigFilter = ref('');
  const selectedConfigName = ref('');
  let page = 1;
  let pageSize = 10;

  const selectRef = ref();
  /** 每个选择器各自维护镜像列表，避免筛选结果影响其他入口 */
  const displayList = ref<DeployableImageTagOutputObj[]>([]);
  // 显式传入空环境表示暂无部署目标，不能回退到单环境页面的当前环境。
  const queryEnvName = computed(() => props.envName ?? trpcDeployStore.curEnvItem?.name ?? '');
  const isProductionEnv = computed(() => (props.envType || trpcDeployStore.curEnvItem?.type) === 'production');
  const configFilterOptions = computed(() => [{ id: '', name: t('全部') }, ...buildConfigs.value]);

  async function handleGetImageList() {
    const envName = queryEnvName.value;
    if (!appDetailStore.appID || !envName) return;
    // 允许获取更多镜像Tag需要满足：
    // 1. 至少获取过一次镜像Tag(maxImageListCount初始化)
    // 2. 当前的imageList不超过count
    if (maxImageListCount !== undefined && displayList.value.length >= maxImageListCount) return;
    const request = imageListRequest;
    loading.value = true;
    try {
      const res = await ApiServerService.ListDeployableImageTags({
        appID: appDetailStore.appID,
        envName,
        page,
        pageSize,
        keyword: imageKeyword.value,
        ...(selectedConfigFilter.value ? { buildConfigID: selectedConfigFilter.value } : {}),
      });
      if (request !== imageListRequest) return;
      maxImageListCount = Number(res.count || 0);
      const results = res.results || [];
      results.forEach(item => tagConfigNames.set(item.tag || '', item.buildConfigName || ''));
      displayList.value = [...displayList.value, ...results];
      syncSelectedConfigName();
    } catch (err) {
      console.error(err);
    } finally {
      if (request === imageListRequest) loading.value = false;
    }
  }

  // 跳转到制品管理页面
  function handleGotoArtifact() {
    selectRef.value?.hidePopover?.();
    router.push({
      name: 'detail',
      params: {
        ...route.params,
        menuName: 'artifact',
      },
    });
  }

  // 跳转到构建管理页面
  function handleGotoBuild() {
    selectRef.value?.hidePopover?.();
    router.push({
      name: 'detail',
      params: {
        ...route.params,
        menuName: 'build',
      },
    });
  }

  function handleSelectConfigFilter(configID: string) {
    if (selectedConfigFilter.value === configID) return;
    selectedConfigFilter.value = configID;
    resetAndFetchImageList();
  }

  function syncSelectedConfigName() {
    selectedConfigName.value =
      supportsMultiBuildConfig.value && value.value ? tagConfigNames.get(value.value) || '' : '';
  }

  // 镜像搜索
  const handleImageSearch = debounce((keyword: string) => {
    imageListRequest += 1;
    imageKeyword.value = keyword;
    page = 1;
    maxImageListCount = undefined;
    loading.value = true;
    displayList.value = [];
    handleGetImageList();
  }, 300);

  function handleScrollToBottom() {
    // 若数据正在加载中，应避免多次请求
    if (loading.value) return;
    page += 1;
    handleGetImageList();
  }

  function resetAndFetchImageList() {
    imageListRequest += 1;
    page = 1;
    maxImageListCount = undefined;
    displayList.value = [];
    handleGetImageList();
  }

  watch(value, syncSelectedConfigName);

  // 配置失效时取消筛选，避免继续按已不存在的配置过滤
  watch([buildConfigs, supportsMultiBuildConfig], () => {
    syncSelectedConfigName();
    if (
      selectedConfigFilter.value &&
      (!supportsMultiBuildConfig.value || !buildConfigs.value.some(item => item.id === selectedConfigFilter.value))
    ) {
      handleSelectConfigFilter('');
    }
  });

  watch(
    [() => appDetailStore.appID, queryEnvName],
    () => {
      selectedConfigFilter.value = '';
      tagConfigNames.clear();
      syncSelectedConfigName();
      resetAndFetchImageList();
    },
    { immediate: true },
  );

  onScopeDispose(() => {
    imageListRequest += 1;
    handleImageSearch.cancel();
  });

  defineExpose({
    closeDropdown() {
      selectRef.value?.hidePopover?.();
    },
    /** 复用的表单或弹窗重新打开时，刷新构建配置并清空筛选 */
    reset() {
      void fetchBuildConfigs();
      handleSelectConfigFilter('');
    },
  });
</script>

<style lang="postcss" scoped>
  /* 隐藏原生输入框文字，改由覆盖层显示 Tag 和配置名 */
  .image-select-wrapper.has-config-badge :deep(.bk-input--text) {
    color: transparent !important;
    -webkit-text-fill-color: transparent;
  }

  .image-select-filter {
    color: var(--bkms-text-body);
    background-color: var(--bkms-bg-page);
  }

  .image-select-filter:hover {
    background-color: var(--bkms-neutral-6);
  }

  .image-select-filter.is-active {
    font-weight: 500;
    color: var(--bkms-text-brand);
    background-color: var(--bkms-bg-active);
  }
</style>
