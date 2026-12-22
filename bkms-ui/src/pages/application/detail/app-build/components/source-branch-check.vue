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
    ref="rootRef"
    aria-live="polite"
    :class="isStandaloneFormItem ? '' : 'mb-[24px] text-[12px]'"
    data-testid="source-branch-check"
  >
    <!-- 正在校验：轻量行内 loading -->
    <div
      v-if="loading"
      class="flex items-center gap-[8px] rounded-bkms-tag bkms-bg-subtle px-[12px] py-[8px] leading-[20px] bkms-text-body"
    >
      <Loading
        loading
        mode="spin"
        size="mini"
        theme="primary"
      />
      <span>{{ $t('正在校验默认分支…') }}</span>
    </div>

    <!-- 阻断异常：接口失败或仓库无分支 -->
    <Alert
      v-else-if="failed || !branchList.length"
      :theme="failed ? 'danger' : 'warning'"
    >
      <div class="flex flex-wrap items-center gap-x-[8px] gap-y-[4px]">
        <span>
          {{ failed ? $t('获取分支列表失败，请重试。') : $t('该代码库暂无分支，请先创建分支或选择其他代码库。') }}
        </span>
        <Button
          text
          theme="primary"
          @click="handleRetry"
        >
          {{ failed ? $t('重试') : $t('重新检测') }}
        </Button>
      </div>
    </Alert>

    <!-- 首次配置代码库或从其他来源切到源码仓库时，直接选择默认分支 -->
    <Form.FormItem
      v-else-if="!configs.length"
      :label="$t('默认分支')"
      required
    >
      <div :class="{ 'branch-field is-error': fieldInvalid(NEW_CONFIG_KEY) }">
        <Select
          :clearable="false"
          filterable
          :model-value="replacements[NEW_CONFIG_KEY]"
          :placeholder="$t('请选择默认分支')"
          @update:model-value="(val: unknown) => setReplacement(NEW_CONFIG_KEY, String(val || ''))"
        >
          <Select.Option
            v-for="branch in branchList"
            :id="branch"
            :key="branch"
            :name="branch"
          />
        </Select>
        <div
          v-if="fieldInvalid(NEW_CONFIG_KEY)"
          class="branch-field-error"
        >
          {{ $t('请选择默认分支') }}
        </div>
      </div>
    </Form.FormItem>

    <!-- 校验完成：用 Alert 反馈，有失效项时下方紧跟表格 -->
    <template v-else>
      <Alert :theme="missing.length && remainingCount > 0 ? 'warning' : 'success'">
        <template #title>
          <i18n-t
            v-if="missing.length && remainingCount > 0 && configs.length > 1"
            keypath="下方 {count} 份配置的原默认分支在新代码库中不存在，请重新选择"
            tag="span"
          >
            <template #count>
              <span
                class="font-bold text-bkms-warning-2"
                data-testid="missing-branch-count"
                >{{ missing.length }}</span
              >
            </template>
          </i18n-t>
          <i18n-t
            v-else-if="missing.length && remainingCount === 0 && configs.length > 1"
            keypath="已为 {count} 份配置选择新默认分支，保存后生效"
            tag="span"
          >
            <template #count>
              <span
                class="font-bold text-bkms-success-2"
                data-testid="selected-branch-count"
                >{{ missing.length }}</span
              >
            </template>
          </i18n-t>
          <template v-else>{{ statusSummary }}</template>
        </template>
        {{ detailHint }}
      </Alert>

      <div
        v-if="missing.length"
        class="mt-[12px] overflow-hidden rounded-bkms-tag border border-solid bkms-line-default bkms-bg-card"
      >
        <div
          class="branch-row border-0 border-b border-solid bkms-line-default bkms-bg-head py-[9px] font-medium bkms-text-title"
        >
          <span>{{ $t('配置名称') }}</span>
          <span>{{ $t('原默认分支') }}</span>
          <span aria-hidden="true" />
          <span class="inline-flex items-center gap-[4px]">
            <span>
              {{ $t('新默认分支') }}
              <span class="text-bkms-danger-2">*</span>
            </span>
            <Popover
              v-if="missing.length > 1"
              :is-show="isBatchBranchShow"
              :padding="16"
              placement="top"
              theme="light"
              trigger="manual"
              :width="320"
            >
              <svg
                v-bk-tooltips="$t('批量设置')"
                :aria-label="$t('批量设置')"
                class="size-[14px] shrink-0 cursor-pointer bkms-text-brand"
                data-testid="batch-branch-trigger"
                fill="currentColor"
                version="1.1"
                viewBox="0 0 64 64"
                xmlns="http://www.w3.org/2000/svg"
                @click="openBatchBranch"
              >
                <g>
                  <path
                    d="M55.4,8.6c-0.8-0.8-2-0.8-2.8,0l-23,23c-0.8,0.8-0.8,2,0,2.8C30,34.8,30.5,35,31,35s1-0.2,1.4-0.6l23-23 C56.2,10.6,56.2,9.4,55.4,8.6z"
                  />
                  <path
                    d="M51,45H19V13h20V9L17,9c-1.1,0-2,0.9-2,2v6H9c-1.1,0-2,0.9-2,2v36c0,1.1,0.9,2,2,2h36c1.1,0,2-0.9,2-2v-6h6 c1.1,0,2-0.9,2-2V25h-4V45z M43,53H11V21h4v26c0,1.1,0.9,2,2,2h26V53z"
                  />
                </g>
              </svg>
              <template #content>
                <div class="text-[16px] leading-[24px] bkms-text-title">{{ $t('批量设置新默认分支') }}</div>
                <Form
                  ref="batchBranchFormRef"
                  class="mt-[16px]"
                  form-type="vertical"
                  :model="batchBranchForm"
                  :rules="batchBranchRules"
                >
                  <Form.FormItem
                    :label="$t('新默认分支')"
                    property="branch"
                    required
                  >
                    <Select
                      v-model="batchBranchForm.branch"
                      :clearable="false"
                      filterable
                      :placeholder="$t('请选择默认分支')"
                    >
                      <Select.Option
                        v-for="branch in branchList"
                        :id="branch"
                        :key="branch"
                        :name="branch"
                      />
                    </Select>
                  </Form.FormItem>
                </Form>
                <div class="mt-[8px] flex justify-end gap-[8px]">
                  <Button
                    theme="primary"
                    @click="confirmBatchBranch"
                  >
                    {{ $t('确定') }}
                  </Button>
                  <Button @click="isBatchBranchShow = false">
                    {{ $t('取消') }}
                  </Button>
                </div>
              </template>
            </Popover>
          </span>
        </div>
        <div
          v-for="item in missing"
          :key="item.id"
          class="branch-row border-0 border-b border-solid bkms-line-default py-[8px] transition-colors last:border-b-0 hover:bkms-bg-head"
          data-testid="missing-branch-row"
        >
          <OverflowTitle
            class="bkms-text-title"
            type="tips"
          >
            {{ item.name }}
          </OverflowTitle>
          <div class="flex min-w-0 items-center gap-[6px]">
            <OverflowTitle
              class="min-w-0 font-mono bkms-text-body line-through"
              type="tips"
            >
              {{ item.repoBuildConfig?.defaultBranch || '--' }}
            </OverflowTitle>
            <Tag
              class="shrink-0"
              size="small"
              theme="danger"
            >
              {{ $t('不存在') }}
            </Tag>
          </div>
          <span
            aria-hidden="true"
            class="select-none text-center bkms-text-secondary"
            >→</span
          >
          <div :class="{ 'branch-field is-error': fieldInvalid(item.id) }">
            <Select
              :clearable="false"
              filterable
              :model-value="replacements[item.id]"
              :placeholder="$t('请选择默认分支')"
              @update:model-value="(val: unknown) => setReplacement(item.id, String(val || ''))"
            >
              <Select.Option
                v-for="branch in branchList"
                :id="branch"
                :key="branch"
                :name="branch"
              />
            </Select>
            <div
              v-if="fieldInvalid(item.id)"
              class="branch-field-error"
            >
              {{ $t('请选择默认分支') }}
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<script setup lang="ts">
  import { computed, nextTick, onBeforeUnmount, reactive, ref, watch } from 'vue';

  import { Alert, Button, Form, Loading, OverflowTitle, Popover, Select, Tag } from 'bkui-vue';
  import { useI18n } from 'vue-i18n';
  import { type BuildConfigProfile } from '~/api/modules/build-configs';
  import { BkintegrationsBkciService } from '~/api/modules/v1';
  import { useSpaceStore } from '~/stores/space';

  import { type SourceBranchSession, NEW_CONFIG_KEY } from './builder-form';

  /** 分支列表接口允许的最大分页大小 */
  const BRANCH_PAGE_SIZE = 100;

  const props = defineProps<{
    /** 需要校验默认分支的已有配置；为空时直接选择默认分支 */
    configs: BuildConfigProfile[];
    repoAlias: string;
    /** 侧滑会话内按代码库缓存的分支列表和已选分支 */
    session: SourceBranchSession;
  }>();

  const emit = defineEmits<{ 'update:session': [session: SourceBranchSession] }>();

  const { locale, t } = useI18n();
  const spaceStore = useSpaceStore();

  const rootRef = ref<HTMLElement>();
  const loading = ref(false);
  const failed = ref(false);
  const showFieldErrors = ref(false);
  const branchList = ref<string[]>([]);
  const replacements = ref<Record<string, string>>({});
  const batchBranchFormRef = ref();
  const isBatchBranchShow = ref(false);
  const batchBranchForm = reactive({ branch: '' });
  const batchBranchRules = {
    branch: [
      {
        message: t('请选择默认分支'),
        trigger: 'change',
        validator: (value: string) => branches.value.has(value),
      },
    ],
  };
  let requestSerial = 0;

  const branches = computed(() => new Set(branchList.value));
  const isStandaloneFormItem = computed(
    () => !loading.value && !failed.value && branchList.value.length > 0 && !props.configs.length,
  );
  const keptConfigs = computed(() => props.configs.filter(item => hasBranch(item.repoBuildConfig?.defaultBranch)));
  const keptNamesText = computed(() => {
    const names = keptConfigs.value.map(item => item.name);
    const isEn = String(locale.value).startsWith('en');
    const sep = isEn ? ', ' : '、';
    if (names.length <= 3) return names.join(sep);
    return isEn ? `${names.slice(0, 3).join(sep)}, etc.` : `${names.slice(0, 3).join(sep)}等`;
  });

  const missing = computed<{ id: string; name: string; repoBuildConfig?: BuildConfigProfile['repoBuildConfig'] }[]>(
    () =>
      props.configs.length
        ? props.configs.filter(item => !hasBranch(item.repoBuildConfig?.defaultBranch))
        : [{ id: NEW_CONFIG_KEY, name: NEW_CONFIG_KEY }],
  );
  const remainingCount = computed(() => missing.value.filter(item => !hasBranch(replacements.value[item.id])).length);
  const statusSummary = computed(() => {
    const isSingle = props.configs.length === 1;
    if (!missing.value.length) {
      return isSingle
        ? t('当前构建配置的默认分支在新代码库中可用，将保留原设置。')
        : t('{count} 份构建配置的默认分支在新代码库中均可用，将保留原设置。', { count: props.configs.length });
    }
    if (remainingCount.value === 0) {
      return isSingle
        ? t('已为当前构建配置选择新默认分支，保存后生效')
        : t('已为 {count} 份配置选择新默认分支，保存后生效', { count: missing.value.length });
    }
    return isSingle
      ? t('当前构建配置的原默认分支在新代码库中不存在，请重新选择')
      : t('下方 {count} 份配置的原默认分支在新代码库中不存在，请重新选择', { count: missing.value.length });
  });
  const detailHint = computed(() => {
    if (missing.value.length && keptConfigs.value.length) {
      return t('{names}将保留原分支；切换后请一并检查构建目录和 Dockerfile 路径。', {
        names: keptNamesText.value,
      });
    }
    return props.configs.length === 1
      ? t('切换代码库后，请检查构建目录和 Dockerfile 路径。')
      : t('切换代码库后，请检查各构建配置的构建目录和 Dockerfile 路径。');
  });
  const blockReason = computed(() => {
    if (loading.value) return t('正在校验默认分支，请稍候');
    if (failed.value) return t('获取分支列表失败，请先重试');
    if (!branchList.value.length) return t('该代码库暂无分支，请先创建分支或更换代码库');
    return '';
  });

  function applyBranches(list: string[]) {
    branchList.value = list;
    const restored: Record<string, string> = {};
    for (const item of missing.value) {
      const branch = props.session.replacements[item.id];
      if (hasBranch(branch)) restored[item.id] = branch;
    }
    replacements.value = restored;
  }

  async function confirmBatchBranch() {
    const valid = await batchBranchFormRef.value?.validate().catch(() => false);
    if (!valid) return;
    updateReplacements(Object.fromEntries(missing.value.map(item => [item.id, batchBranchForm.branch])));
    isBatchBranchShow.value = false;
  }

  /** 接口不返回总数，逐页拉取直到最后一页。 */
  async function fetchAllBranches(serial: number) {
    const names = new Set<string>();
    for (let page = 1; ; page++) {
      const list =
        (await BkintegrationsBkciService.listBkCIRepositoryBranches({
          workspaceID: spaceStore.currentSpace,
          repositoryID: props.repoAlias,
          repositoryType: 'NAME',
          page,
          pageSize: BRANCH_PAGE_SIZE,
        })) || [];
      if (serial !== requestSerial) return [];
      const size = names.size;
      for (const item of list) {
        if (item.name) names.add(item.name);
      }
      if (list.length < BRANCH_PAGE_SIZE) return Array.from(names);
      // 分页没有推进时中止，避免无限请求
      if (names.size === size) throw new Error('Repeated branch page');
    }
  }

  function fieldInvalid(id: string) {
    return showFieldErrors.value && !hasBranch(replacements.value[id]);
  }

  function handleRetry() {
    void loadBranches(true);
  }

  function hasBranch(branch?: string) {
    return !!branch && branches.value.has(branch);
  }

  async function loadBranches(force = false) {
    const serial = ++requestSerial;
    const { branches: cached, replacements: draft } = props.session;
    isBatchBranchShow.value = false;
    showFieldErrors.value = false;
    failed.value = false;
    if (!force && cached) {
      applyBranches(cached);
      loading.value = false;
      return;
    }
    branchList.value = [];
    replacements.value = {};
    loading.value = true;
    try {
      const list = await fetchAllBranches(serial);
      if (serial !== requestSerial) return;
      applyBranches(list);
      emit('update:session', { branches: list, replacements: replacements.value });
    } catch {
      if (serial !== requestSerial) return;
      emit('update:session', { replacements: draft });
      failed.value = true;
    } finally {
      if (serial === requestSerial) loading.value = false;
    }
  }

  function openBatchBranch() {
    if (isBatchBranchShow.value) {
      isBatchBranchShow.value = false;
      return;
    }
    batchBranchForm.branch = '';
    isBatchBranchShow.value = true;
    void nextTick(() => batchBranchFormRef.value?.clearValidate());
  }

  function setReplacement(id: string, branch: string) {
    updateReplacements({ ...replacements.value, [id]: branch });
  }

  function updateReplacements(next: Record<string, string>) {
    replacements.value = next;
    emit('update:session', { branches: branchList.value, replacements: next });
  }

  /** 未选完不禁用保存；点保存时标出空的新默认分支。通过时返回需要更新的配置分支。 */
  function validate(): null | Record<string, string> {
    if (blockReason.value) return null;
    showFieldErrors.value = remainingCount.value > 0;
    if (showFieldErrors.value) {
      void nextTick(() =>
        rootRef.value
          ?.querySelector('.branch-field.is-error')
          ?.scrollIntoView?.({ behavior: 'smooth', block: 'center' }),
      );
      return null;
    }
    return Object.fromEntries(missing.value.map(item => [item.id, replacements.value[item.id]]));
  }

  watch(
    () => props.repoAlias,
    () => void loadBranches(),
    { immediate: true },
  );

  onBeforeUnmount(() => {
    requestSerial += 1;
  });

  defineExpose({ blockReason, validate });
</script>

<style scoped>
  :deep(.bk-alert .bk-alert-wraper) {
    align-items: flex-start;
  }

  :deep(.bk-alert .bk-alert-icon-info) {
    margin-top: 1px;
    margin-left: 1px;
  }

  .branch-row {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr) 16px minmax(0, 1.35fr);
    gap: 12px;
    align-items: center;
    padding-right: 16px;
    padding-left: 16px;
  }

  /* 可见边框在内部 input / tag 上，.bk-select 自身没有边框 */
  .branch-field.is-error :deep(.bk-select .bk-input),
  .branch-field.is-error :deep(.bk-select .bk-input:hover:not(.is-disabled)),
  .branch-field.is-error :deep(.bk-select .bk-input.is-focused:not(.is-readonly)),
  .branch-field.is-error :deep(.bk-select .bk-select-tag),
  .branch-field.is-error :deep(.bk-select.is-focus .bk-select-tag) {
    border-color: var(--bkms-line-danger);
  }

  .branch-field-error {
    margin-top: 4px;
    font-size: 12px;
    line-height: 20px;
    color: var(--bkms-danger-2);
  }
</style>
