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
  <div class="flex flex-col h-full overflow-hidden">
    <TabHeader
      v-model:active-tab="activeTab"
      :tabs="tabList"
      :title="$t('构建管理')"
    />

    <div class="min-h-0 flex-1 overflow-hidden">
      <component
        :is="currentComponent"
        @change="handleConfigChange"
      />
    </div>
  </div>
</template>

<script setup lang="ts">
  import type { Component } from 'vue';
  import { computed, onMounted, watch } from 'vue';

  import { useI18n } from 'vue-i18n';
  import { useRoute } from 'vue-router';
  import TabHeader from '~/components/tab-header.vue';
  import { useUrlQuerySync } from '~/composables/use-url-query-sync';
  import { useAppDetail } from '~/stores/app-detail';

  import BuildConfig from './build-config.vue';
  import BuildRecords from './build-records.vue';
  import { BUILD_TAB_NAMES, isPendingBuilderSource } from './build-tabs';

  import type { TabItem } from '~/components/tab-header.vue';

  const { t } = useI18n();
  const route = useRoute();
  const appDetailStore = useAppDetail();

  interface TabConfig extends TabItem {
    component: Component;
  }

  const tabList: TabConfig[] = [
    { label: t('构建记录'), name: BUILD_TAB_NAMES.records, component: BuildRecords },
    { label: t('构建配置'), name: BUILD_TAB_NAMES.configs, component: BuildConfig },
  ];

  // Tab 与 URL query（activeTab）双向同步锚定；「去配置」跳转时直接落到构建配置
  const { fields } = useUrlQuerySync({
    activeTab: {
      queryKey: 'activeTab',
      data: {
        allowed: tabList.map(tab => tab.name),
        default: BUILD_TAB_NAMES.records,
        override: valueFromQuery =>
          isPendingBuilderSource(appDetailStore.pendingBuilderSource)
            ? BUILD_TAB_NAMES.configs
            : (valueFromQuery ?? BUILD_TAB_NAMES.records),
      },
    },
  });
  const activeTab = fields.activeTab;

  const currentComponent = computed(() => {
    const tab = tabList.find(item => item.name === activeTab.value);
    return tab?.component || BuildRecords;
  });

  /** URL 已落到构建配置后再消费「去配置」标记，避免 Tab 被默认值改回构建记录。 */
  function consumePendingWhenConfigTabReady() {
    if (route.query.activeTab !== BUILD_TAB_NAMES.configs) return;
    if (!isPendingBuilderSource(appDetailStore.pendingBuilderSource)) return;
    appDetailStore.consumePendingBuilderSource();
  }

  /** 配置变更后同步应用详情，避免基本信息仍显示旧的默认构建配置。 */
  function handleConfigChange() {
    appDetailStore.fetchAppDetail();
  }

  onMounted(consumePendingWhenConfigTabReady);
  watch(() => route.query.activeTab, consumePendingWhenConfigTabReady);
</script>
