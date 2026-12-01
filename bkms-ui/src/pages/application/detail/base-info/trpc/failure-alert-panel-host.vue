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
  <FailureAlertPanel
    :enable-alarm-detail="false"
    @refresh="handleRefresh"
  />
</template>

<script setup lang="ts">
  import { computed, provide, ref, watch } from 'vue';

  import { FailureAlertPanel, useIncidentProvider } from '~/pages/application/detail/deploy/failure-view-init';

  const props = defineProps<{
    /** 蓝鲸监控业务 ID */
    bizId: string;
    /** 故障 ID，为空时组件不会发起请求 */
    incidentId: string;
  }>();

  const emits = defineEmits<{
    refresh: [];
  }>();

  /** 故障 ID，供包内 inject 使用 */
  const incidentIdRef = computed(() => props.incidentId);
  useIncidentProvider(incidentIdRef);

  /** 业务 ID 列表，为空时视图/明细不请求 */
  const bkzIds = ref<string[]>([]);
  watch(
    () => props.bizId,
    bizId => {
      bkzIds.value = bizId ? [bizId] : [];
    },
    { immediate: true },
  );
  provide('bkzIds', bkzIds);

  /** 故障详情，告警操作等能力依赖 incident_id */
  const incidentDetail = computed(() => ({
    incident_id: props.incidentId,
  }));
  provide('incidentDetail', incidentDetail);

  /** 检索输入值联想；不提供则只有字段建议 */
  provide('valueMap', ref<Record<string, Array<{ id: string; name: string }>>>({}));

  function handleRefresh() {
    emits('refresh');
  }
</script>
