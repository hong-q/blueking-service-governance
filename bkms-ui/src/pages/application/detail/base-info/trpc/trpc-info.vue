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
  <div class="h-full">
    <Skeleton :loading="isLoading || appDetailStore.loading">
      <template #loading>
        <Layout.shape
          :height="28"
          width="100%"
        />
        <div class="grid grid-cols-2 gap-4 gap-y-2 my-[16px] pl-[60px]">
          <Layout.formItem />
          <Layout.formItem />
          <Layout.formItem />
          <Layout.formItem />
        </div>
        <Layout.shape
          :height="28"
          width="100%"
        />
        <div class="grid grid-cols-2 gap-4 gap-y-2 my-[16px] pl-[60px]">
          <Layout.formItem />
          <Layout.formItem />
        </div>
        <Layout.shape
          :height="28"
          width="100%"
        />
        <div class="grid grid-cols-2 gap-4 gap-y-2 my-[16px] pl-[60px]">
          <Layout.formItem />
          <Layout.formItem />
          <Layout.formItem />
          <Layout.formItem />
        </div>
      </template>
      <div class="flex flex-col gap-[16px]">
        <BkmsContent
          class="info-title shadow-[0_2px_4px_0_var(--bkms-shadow-card)]"
          :title="$t('基础信息')"
        >
          <div class="grid grid-cols-2 gap-[12px] gap-y-2 p-[16px] pl-[60px] bkms-bg-card">
            <FieldItem
              :container-height="20"
              :field-value="$t('类型')"
            >
              <template #value>
                <div class="shrink-0">
                  <TypeIcon
                    :framework="appData?.framework"
                    :language="appData?.language"
                    :type="appType"
                  >
                    <template #label>
                      <span class="bkms-text-title leading-[20px] text-[14px] font-bold ml-[6px]">
                        {{ appTypeLabel }}
                      </span>
                    </template>
                  </TypeIcon>
                </div>
              </template>
            </FieldItem>
            <FieldItem
              :container-height="20"
              :field-value="$t('空间名称')"
              :value="appData?.workspaceID"
              value-color="var(--bkms-neutral-1)"
            />
            <FieldItem
              :container-height="20"
              :field-value="$t('应用名称')"
              :value="appData?.name"
              value-color="var(--bkms-neutral-1)"
            />
            <FieldItem
              :container-height="20"
              :field-value="`${$t('应用')} ID`"
              :value="appData?.id"
              value-color="var(--bkms-neutral-1)"
            />
          </div>
        </BkmsContent>

        <!-- 构建配置只读摘要 + 快捷跳转入口（统一在「构建管理 → 构建配置」中编辑） -->
        <BkmsContent
          class="info-title shadow-[0_2px_4px_0_var(--bkms-shadow-card)]"
          :title="$t('构建配置')"
        >
          <template #action>
            <Button
              class="text-[12px]"
              text
              theme="primary"
              @click="goBuildConfigs()"
            >
              {{ $t('前往构建管理') }}
              <Share class="ml-[4px] text-[12px]" />
            </Button>
          </template>
          <div class="bkms-bg-card">
            <!-- 0 份配置；加载失败不算没有配置 -->
            <div
              v-if="!hasAnyBuildConfig && !buildConfigsLoadFailed"
              class="flex items-center gap-[4px] p-[16px] pl-[60px] text-[12px] bkms-text-secondary"
            >
              <span>{{ $t('暂未配置构建配置') }}，</span>
              <Button
                class="text-[12px]"
                text
                theme="primary"
                @click="goBuildConfigs()"
              >
                {{ canCreateConfig ? $t('前往新建') : $t('前往设置') }}
              </Button>
            </div>

            <template v-else>
              <!-- 多配置时先列出全部配置名称，方便快速总览 -->
              <div
                v-if="hasMultipleConfigs"
                class="flex flex-wrap items-center gap-[8px] px-[60px] py-[12px] text-[12px]"
              >
                <span class="bkms-text-body shrink-0">
                  {{ $t('共 {count} 份配置', { count: buildConfigs.length }) }}：
                </span>
                <Tag
                  v-for="item in buildConfigs"
                  :key="item.id"
                  :aria-pressed="item.id === selectedConfigID"
                  class="cursor-pointer"
                  role="button"
                  tabindex="0"
                  :theme="item.id === selectedConfigID ? 'info' : undefined"
                  @click="selectConfig(item.id)"
                  @keydown.enter="selectConfig(item.id)"
                  @keydown.space.prevent="selectConfig(item.id)"
                >
                  {{ item.name }}
                  <span v-if="item.isDefault">（{{ $t('默认') }}）</span>
                </Tag>
              </div>
              <div
                v-if="hasMultipleConfigs"
                class="mx-[16px] h-px bg-bkms-neutral-6"
              />

              <!-- 点上方名称就地切换详情，不离开基本信息 -->
              <div
                v-if="hasMultipleConfigs && viewedBuildConfig?.name"
                class="px-[60px] pt-[12px] text-[12px] font-bold bkms-text-body"
              >
                {{ viewedBuildConfig.isDefault ? $t('默认配置') : $t('当前配置') }}：{{ viewedBuildConfig.name }}
              </div>

              <!-- 构建配置详情 -->
              <BuildConfigDetail
                class="!p-[16px] !pl-[60px]"
                :config="buildConfigsLoadFailed ? appData?.buildConfig : viewedBuildConfig"
                @view="goBuildConfigs(true)"
              />
            </template>
          </div>
        </BkmsContent>

        <div class="flex items-center gap-[12px] mt-[8px]">
          <Button
            theme="danger"
            @click="showDeleteDialog = true"
          >
            {{ $t('删除应用') }}
          </Button>
          <div class="flex items-center gap-[4px] text-[12px]">
            <ExclamationCircleShape class="text-[14px] text-bkms-warning-2" />
            <span class="bkms-text-body">
              {{ $t('删除应用后，所有相关的配置、部署信息和操作记录将永久丢失，此操作不可恢复。') }}
            </span>
          </div>
        </div>
      </div>
      <!-- 删除应用弹窗 -->
      <DeleteAppDialog v-model:is-show="showDeleteDialog" />
    </Skeleton>
  </div>
</template>
<script setup lang="ts">
  import { computed, onBeforeMount, ref, watch } from 'vue';

  import { Button, Tag } from 'bkui-vue';
  import { ExclamationCircleShape, Share } from 'bkui-vue/lib/icon';
  import { useI18n } from 'vue-i18n';
  import { useRoute, useRouter } from 'vue-router';
  import { AppDetailOutputObj } from '~/@types/v1/app';
  import { type BuildConfigProfile, BuildConfigsService } from '~/api/modules/build-configs';
  import { APP_FRAMEWORKS } from '~/common/app-types';
  import Layout from '~/components/skeleton/skeleton-layout';
  import { getAppDisplayKind, getAppDisplayLabel } from '~/composables/app-type';
  import DeleteAppDialog from '~/pages/application/components/delete-app-dialog.vue';
  import TypeIcon from '~/pages/application/components/type-icon.vue';
  import { BUILD_CONFIG_ACTION_QUERY, BUILD_TAB_NAMES } from '~/pages/application/detail/app-build/build-tabs';
  import BuildConfigDetail from '~/pages/application/detail/app-build/components/build-config-detail.vue';
  import { useAppDetail } from '~/stores/app-detail';

  const { t } = useI18n();
  const route = useRoute();
  const router = useRouter();
  const appDetailStore = useAppDetail();

  // 应用类型（根据实际应用类型动态确定）
  const appType = computed(() => appDetailStore.appType);

  // 应用数据
  const appData = ref<AppDetailOutputObj>();
  /** tRPC 应用在类型后标明语言，如「tRPC · Python」 */
  const appTypeLabel = computed(() => {
    const kind = getAppDisplayKind(appData.value || { type: appType.value });
    const label = t(getAppDisplayLabel(kind));
    const language = appData.value?.language || appDetailStore.runtime?.language;
    if (kind !== APP_FRAMEWORKS.TRPC || !language) return label;

    return `${label} · ${getAppDisplayLabel(language)}`;
  });
  /** 后端已把应用级来源合并进每份配置，无需再单独请求构建来源 */
  const buildConfigs = ref<BuildConfigProfile[]>([]);
  /** 列表加载失败时沿用应用详情里的构建配置展示，取不到的字段显示 -- */
  const buildConfigsLoadFailed = ref(false);

  // 删除应用
  const showDeleteDialog = ref(false);

  const hasMultipleConfigs = computed(() => buildConfigs.value.length > 1);
  /** 多份配置时，当前正在查看的那一份；点标签只改这里 */
  const selectedConfigID = ref('');

  const defaultBuildConfig = computed<BuildConfigProfile | undefined>(
    () => buildConfigs.value.find(item => item.isDefault) ?? buildConfigs.value[0],
  );

  const viewedBuildConfig = computed(
    () => buildConfigs.value.find(item => item.id === selectedConfigID.value) ?? defaultBuildConfig.value,
  );

  const hasAnyBuildConfig = computed(() => Boolean(defaultBuildConfig.value));
  /** 流水线和镜像仓库不支持新建配置，没有配置时只能去设置来源 */
  const canCreateConfig = computed(() => {
    const sourceType = appData.value?.buildConfig?.sourceType;
    return sourceType !== 'pipeline' && sourceType !== 'imageRegistry';
  });

  /** 获取构建配置列表，失败由请求层统一弹出报错。 */
  async function fetchBuildConfigs() {
    const appID = appDetailStore.appID;
    if (!appID) return;
    const configs = await BuildConfigsService.list({ appID }).catch(() => null);
    buildConfigsLoadFailed.value = configs === null;
    buildConfigs.value = configs ?? [];
    syncSelectedConfig(buildConfigs.value);
  }

  /**
   * 跳转到构建管理的构建配置 Tab，基本信息页不再就地编辑。
   * openEditor 为 true 时，跳转后直接打开配置侧滑（仅流水线「查看配置」使用）。
   */
  function goBuildConfigs(openEditor = false) {
    router.push({
      name: 'detail',
      params: {
        ...route.params,
        menuName: 'build',
      },
      query: {
        activeTab: BUILD_TAB_NAMES.configs,
        ...(openEditor && { [BUILD_CONFIG_ACTION_QUERY]: 'edit' }),
      },
    });
  }

  /** 点击配置标签后，只切换下方详情。 */
  function selectConfig(configID: string) {
    selectedConfigID.value = configID;
  }

  function syncSelectedConfig(configs: BuildConfigProfile[]) {
    if (configs.some(item => item.id === selectedConfigID.value)) return;
    selectedConfigID.value = configs.find(item => item.isDefault)?.id || configs[0]?.id || '';
  }

  /**
   * 获取应用数据与构建配置
   */
  const isLoading = ref(false);
  async function getData() {
    isLoading.value = true;
    try {
      const [detail] = await Promise.all([appDetailStore.fetchAppDetail(), fetchBuildConfigs()]);
      appData.value = detail || ({} as AppDetailOutputObj);
    } finally {
      isLoading.value = false;
    }
  }

  // 监听应用详情变化，更新页面数据
  watch(
    () => appDetailStore.appDetail,
    newDetail => {
      appData.value = newDetail || ({} as AppDetailOutputObj);
    },
    { immediate: true },
  );

  onBeforeMount(() => {
    getData();
  });
</script>

<style lang="postcss" scoped>
  .info-title :deep(.bkms-content-title) {
    background-color: var(--bkms-neutral-6);
  }
</style>
