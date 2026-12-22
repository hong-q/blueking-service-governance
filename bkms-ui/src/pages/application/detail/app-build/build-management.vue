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
  <!-- Helm、Agones 复用构建记录页的旧版交互；其他应用拆成「构建记录」和「构建配置」 -->
  <BuildRecords v-if="isHelmLike" />
  <BuildManagementTabs v-else />
</template>

<script setup lang="ts">
  import { computed } from 'vue';

  import { isHelmLikeAppType } from '~/composables/app-type';
  import { useAppDetail } from '~/stores/app-detail';

  import BuildManagementTabs from './build-management-tabs.vue';
  import BuildRecords from './build-records.vue';

  const appDetailStore = useAppDetail();
  /** Helm、Agones 保持原有构建管理交互，不进入多份构建配置。 */
  const isHelmLike = computed(() => isHelmLikeAppType(appDetailStore.appType || appDetailStore.appDetail?.type));
</script>
