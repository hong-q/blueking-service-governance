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
  <!-- 触发器沿用 bkui Select 默认输入框，外观和交互态与代码分支一致 -->
  <div
    ref="rootRef"
    class="build-config-select"
    :class="{ 'has-default-tag': showDefaultTag }"
    v-bind="$attrs"
  >
    <Select
      ref="selectRef"
      v-model="value"
      class="w-full"
      :clearable="false"
      filterable
      :placeholder="$t('请选择构建配置')"
      :popover-options="{ extCls: popoverExtCls }"
      :search-placeholder="$t('输入关键字搜索')"
    >
      <Select.Option
        v-for="item in props.configs"
        :key="item.id"
        :name="item.name"
        :value="item.id"
      >
        <div class="flex items-center gap-[6px] min-w-0">
          <span class="truncate">{{ item.name }}</span>
          <Tag
            v-if="item.isDefault"
            size="small"
            theme="info"
          >
            {{ $t('默认') }}
          </Tag>
        </div>
      </Select.Option>
    </Select>
    <!-- 收起触发器上复用选项里的默认标记，不改原生输入框的边框和交互态 -->
    <Tag
      v-if="showDefaultTag"
      ref="tagRef"
      class="build-config-select-default-tag"
      size="small"
      :style="{ left: `${defaultTagLeft}px` }"
      theme="info"
    >
      {{ $t('默认') }}
    </Tag>
    <!-- 用与输入框相同的字体测量名称宽度，用来放置标记 -->
    <span
      ref="measureRef"
      aria-hidden="true"
      class="build-config-select-measure"
    >
      {{ selectedConfig?.name }}
    </span>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue';

  import { Select, Tag } from 'bkui-vue';
  import { useNestedPopoverSelectBlur } from '~/composables/use-nested-popover-select-blur';

  import type { BuildConfigProfile } from '~/api/modules/build-configs';

  defineOptions({ inheritAttrs: false });

  interface Props {
    configs: BuildConfigProfile[];
  }

  const props = defineProps<Props>();
  const model = defineModel<string>({ default: '' });
  /** Select 清空时可能回传空值，统一成空串，避免把非法 ID 传给接口。 */
  const value = computed({
    get: () => model.value || '',
    set: (next: string) => {
      model.value = next || '';
    },
  });
  /** 外层容器，用来量触发器宽度并承接父级传入的 class。 */
  const rootRef = ref<HTMLElement>();
  /** 内部 bkui Select，嵌套弹层里用来收起并失焦。 */
  const selectRef = ref<InstanceType<typeof Select>>();
  /** 每个实例独立面板 class，避免把其它下拉误判成本控件。 */
  const popoverExtCls = `build-config-select-popover-${useId().replace(/:/g, '')}`;
  /** 当前选中的构建配置，收起触发器据此决定是否显示「默认」。 */
  const selectedConfig = computed(() => props.configs.find(item => item.id === value.value));
  /** 选中默认配置时，在原生触发器文字后叠上「默认」。 */
  const showDefaultTag = computed(() => Boolean(selectedConfig.value?.isDefault));
  /** 「默认」标记实例，用来量宽度。 */
  const tagRef = ref<InstanceType<typeof Tag>>();
  /** 隐藏测量节点，字体与输入框保持一致。 */
  const measureRef = ref<HTMLElement>();
  /** 「默认」标记相对触发器左边的距离。 */
  const defaultTagLeft = ref(0);
  /** 监听触发器宽度变化，名称过长时重新摆放标记。 */
  let resizeObserver: ResizeObserver | undefined;

  /** 判断节点是否落在本 Select 触发器或本实例下拉面板上。 */
  function containsTarget(target: Node | null) {
    if (!target) return false;

    const selectEl = (selectRef.value as undefined | { $el?: HTMLElement })?.$el;
    if (selectEl?.contains(target)) return true;

    return Boolean(document.querySelector(`.${popoverExtCls}`)?.contains(target));
  }

  /** 嵌套 Popover：收起下拉并让 Select 失焦。 */
  function dismiss() {
    selectRef.value?.hidePopover?.();
    selectRef.value?.handleBlur?.();
  }

  /** 按选中名称宽度把「默认」放到文字后面，长名称时贴在箭头左侧。 */
  function updateDefaultTagPosition() {
    if (!showDefaultTag.value) return;

    const root = rootRef.value;
    const input = root?.querySelector('.bk-input--text') as HTMLInputElement | null;
    const measure = measureRef.value;
    const tagEl = (tagRef.value as undefined | { $el?: HTMLElement })?.$el;
    if (!root || !input || !measure || !tagEl) return;

    const inputStyle = getComputedStyle(input);
    measure.style.font = inputStyle.font;
    const nameWidth = measure.offsetWidth;
    const paddingLeft = Number.parseFloat(inputStyle.paddingLeft) || 8;
    const arrowSpace = 28;
    const gap = 6;
    const tagWidth = tagEl.offsetWidth;
    const maxLeft = root.clientWidth - arrowSpace - tagWidth;
    defaultTagLeft.value = Math.min(paddingLeft + nameWidth + gap, Math.max(paddingLeft, maxLeft));
  }

  watch([showDefaultTag, selectedConfig, value], async () => {
    await nextTick();
    updateDefaultTagPosition();
  });

  onMounted(() => {
    updateDefaultTagPosition();
    if (rootRef.value) {
      resizeObserver = new ResizeObserver(() => {
        updateDefaultTagPosition();
      });
      resizeObserver.observe(rootRef.value);
    }
  });

  onBeforeUnmount(() => {
    resizeObserver?.disconnect();
  });

  // 外层 Popover 会吞掉 clickoutside，改由公共 hook 在 mousedown 时处理弹层内失焦
  useNestedPopoverSelectBlur({
    containsTarget,
    dismiss,
  });
</script>

<style scoped>
  .build-config-select {
    position: relative;
  }

  /* 标记不拦截点击，悬停、聚焦仍落在原生 Select 上 */
  .build-config-select-default-tag {
    position: absolute;
    top: 50%;
    z-index: 1;
    pointer-events: none;
    transform: translateY(-50%);
  }

  /* 给箭头和「默认」留出右侧空间，避免长名称压住标记 */
  .build-config-select.has-default-tag :deep(.bk-input--text) {
    padding-right: 72px;
  }

  .build-config-select-measure {
    position: absolute;
    top: 0;
    left: 0;
    visibility: hidden;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
