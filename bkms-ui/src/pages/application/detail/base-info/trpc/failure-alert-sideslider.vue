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
  <Sideslider
    v-model:is-show="isShow"
    :width="1200"
    @closed="handleClose"
  >
    <template #header>
      <span class="text-[#313238] text-[16px] px-[16px]">{{ $t('测试告警视图') }}</span>
    </template>

    <div class="flex flex-col h-[calc(100vh-52px)] bg-[#F5F7FA]">
      <!-- 测试参数区：便于切换真实故障 ID / 业务 ID 验证拉数 -->
      <div class="flex flex-wrap items-center gap-[12px] px-[24px] py-[16px] bg-[#fff] border-b border-[#DCDEE5]">
        <div class="flex items-center gap-[8px]">
          <span class="text-[12px] text-[#4D4F56] shrink-0">{{ $t('故障 ID') }}</span>
          <Input
            v-model.trim="incidentIdInput"
            class="w-[280px]"
            clearable
            :placeholder="$t('请输入故障 ID')"
          />
        </div>
        <div class="flex items-center gap-[8px]">
          <span class="text-[12px] text-[#4D4F56] shrink-0">{{ $t('业务 ID') }}</span>
          <Input
            v-model.trim="bizIdInput"
            class="w-[160px]"
            clearable
            :placeholder="$t('蓝鲸监控业务 ID')"
          />
        </div>
        <span class="text-[12px] text-[#979BA5]">
          {{ $t('填写真实故障 ID 与业务 ID 后可验证列表拉数；留空仅测试组件渲染。') }}
        </span>
      </div>

      <div class="flex-1 min-h-0 overflow-auto px-[24px] py-[16px]">
        <Suspense v-if="canRenderPanel">
          <FailureAlertPanelHost
            :biz-id="bizIdInput"
            :incident-id="incidentIdInput"
            @refresh="handlePanelRefresh"
          />
          <template #fallback>
            <div class="h-[240px]"></div>
          </template>
        </Suspense>
        <Exception
          v-else
          :description="$t('请填写故障 ID 后再加载告警视图')"
          scene="part"
          type="empty"
        />
      </div>
    </div>
  </Sideslider>
</template>

<script setup lang="ts">
  import { computed, defineAsyncComponent, ref, watch } from 'vue';

  import { Exception, Input, Message, Sideslider } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { setupFailureViewWindowGlobals } from '~/pages/application/detail/deploy/failure-view-runtime';
  import { useSpaceStore } from '~/stores/space';
  import { useUserStore } from '~/stores/user';

  /** 延迟加载宿主组件，确保 window.i18n 已挂载后再 import 包 */
  const FailureAlertPanelHost = defineAsyncComponent({
    loader: () => import('./failure-alert-panel-host.vue'),
    loadingComponent: undefined,
    delay: 0,
  });

  const isShow = defineModel<boolean>('isShow', { default: false });

  const { t } = useI18n();
  const spaceStore = useSpaceStore();
  const userStore = useUserStore();

  /** 测试用故障 ID */
  const incidentIdInput = ref('1774250762140464');
  /** 测试用业务 ID，默认取当前空间绑定的监控项目 ID */
  const bizIdInput = ref(10);

  /** 至少填写故障 ID 才挂载面板，避免空 ID 下无意义请求 */
  const canRenderPanel = computed(() => !!incidentIdInput.value);

  /** 侧滑打开时补齐 failure-view 运行时全局变量 */
  function ensureRuntimeGlobals() {
    setupFailureViewWindowGlobals({
      bizId: bizIdInput.value,
      username: userStore.currentUsername,
    });
  }

  watch(
    isShow,
    visible => {
      if (!visible) return;

      const defaultBizId = spaceStore.workspaceDetail?.bkSystems?.bkMonitorProjectID ?? '';
      if (!bizIdInput.value && defaultBizId) {
        bizIdInput.value = Number(defaultBizId);
      }
      ensureRuntimeGlobals();
    },
    { immediate: true },
  );

  watch(bizIdInput, () => {
    if (isShow.value) {
      ensureRuntimeGlobals();
    }
  });

  function handleClose() {
    incidentIdInput.value = '';
    bizIdInput.value = 10;
  }

  function handlePanelRefresh() {
    Message({
      theme: 'success',
      message: t('告警操作成功，可在此验证 refresh 事件'),
      delay: 2000,
    });
  }
</script>

<style lang="postcss" scoped>
  :deep(.bk-modal-content) {
    scrollbar-gutter: auto !important;
    background-color: #f5f7fa;
  }
</style>
