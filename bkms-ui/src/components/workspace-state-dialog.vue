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
  <Dialog
    v-model:is-show="isShow"
    :quick-close="false"
    render-directive="if"
    :title="copy.title"
    :width="640"
    @shown="handleShown"
  >
    <div class="text-[14px] bkms-text-body">
      {{ $t('空间：{0}', [workspaceName || workspaceId || '--'])
      }}<span
        v-if="workspaceName && workspaceId"
        class="bkms-text-secondary"
        >（{{ workspaceId }}）</span
      >
    </div>
    <Alert
      class="mt-[12px]"
      :theme="copy.alertTheme"
      :title="copy.notice"
    />

    <div class="mt-[20px]">
      <div class="text-[14px] bkms-text-title font-bold">
        {{ copy.section }}
      </div>
      <div
        v-if="rows.length"
        class="mt-[4px] text-[12px] bkms-text-secondary"
      >
        {{ copy.sectionTip }}
      </div>

      <Loading
        class="mt-[12px] min-h-[72px]"
        :loading="loading"
      >
        <div
          v-if="loadFailed"
          :class="EMPTY_STATE_CLASS"
        >
          {{ $t('关联项目加载失败') }}
          <Button
            class="ml-[8px]"
            text
            theme="primary"
            @click="loadProjects"
          >
            {{ $t('重试') }}
          </Button>
        </div>
        <div
          v-else-if="!loading && !rows.length && !readyNote"
          :class="EMPTY_STATE_CLASS"
        >
          {{ copy.empty }}
        </div>
        <ul
          v-else-if="rows.length"
          class="mt-[12px] border border-solid bkms-line-default rounded-bkms-control"
        >
          <li
            v-for="row in rows"
            :key="row.system"
            class="flex items-start px-[16px] py-[12px] transition-colors [&:not(:last-child)]:border-b [&:not(:last-child)]:border-solid [&:not(:last-child)]:border-b-bkms-neutral-6"
            :class="
              isDisable
                ? [row.selectable ? 'cursor-pointer' : 'cursor-not-allowed', row.selectable && 'hover:bkms-bg-hover']
                : ''
            "
            @click="isDisable && row.selectable && handleToggle(row.system, !selected.includes(row.system))"
          >
            <span
              v-if="isDisable"
              class="mr-[12px] h-[22px] flex items-center"
              @click.stop
            >
              <Checkbox
                :disabled="!row.selectable"
                :model-value="selected.includes(row.system)"
                @change="(checked: boolean) => handleToggle(row.system, checked)"
              />
            </span>
            <div class="flex-1 min-w-0">
              <div class="flex items-center leading-[22px]">
                <span
                  class="shrink-0 text-[14px]"
                  :class="!isDisable || row.selectable ? 'bkms-text-title' : 'bkms-text-secondary'"
                >
                  {{ SYSTEM_LABEL[row.system] }}
                </span>
                <Tag
                  class="ml-[8px] shrink-0"
                  size="small"
                  :theme="row.origin === 'created' ? 'info' : undefined"
                >
                  {{ row.origin === 'created' ? $t('随空间创建') : $t('绑定的已有项目') }}
                </Tag>
                <span
                  v-if="row.state === 'Disabled'"
                  class="ml-[12px] shrink-0 inline-flex items-center text-[12px] bkms-text-secondary"
                >
                  <i class="mr-[4px] w-[6px] h-[6px] rounded-bkms-full bg-bkms-navy-5"></i>
                  {{ $t('已停用') }}
                </span>
              </div>
              <div class="mt-[2px] flex min-w-0 leading-[20px]">
                <span
                  class="inline-flex items-center max-w-full min-w-0 text-[12px]"
                  :class="
                    row.state === 'Disabled'
                      ? 'bkms-text-secondary'
                      : 'bkms-text-body hover:bkms-text-brand cursor-pointer'
                  "
                  @click.stop="row.state !== 'Disabled' && row.id && handleToLink(SYSTEM_LINK[row.system], row.id)"
                >
                  <span class="truncate">{{ row.name || row.id }}</span>
                  <Share
                    v-if="row.state !== 'Disabled'"
                    class="ml-[4px] shrink-0 bkms-text-brand"
                  />
                </span>
              </div>
              <div
                v-if="row.hint"
                class="mt-[2px] text-[12px] leading-[20px]"
                :class="row.blocked ? 'text-bkms-warning-1' : 'bkms-text-secondary'"
              >
                {{ row.hint }}
              </div>
              <div
                v-if="row.cleanupWarning"
                class="mt-[4px] flex items-start rounded-bkms-control bkms-bg-page px-[12px] py-[8px] text-[12px] leading-[20px]"
              >
                <Warn
                  class="mr-[4px] mt-[3px] shrink-0"
                  fill="var(--bkms-warning-1)"
                  height="14px"
                  width="14px"
                />
                <i18n-t
                  keypath="停用项目后，系统将定期清理已停用项目下{0}。请备份{1}数据后再停用！"
                  tag="span"
                >
                  <span class="font-bold text-bkms-danger-2">{{ $t('流水线产生的构建日志、制品、报告') }}</span>
                  <span class="font-bold text-bkms-danger-2">{{ $t('需要的') }}</span>
                </i18n-t>
              </div>
            </div>
          </li>
        </ul>
        <div
          v-if="!loading && !loadFailed && readyNote"
          class="mt-[8px] text-[12px] leading-[20px] bkms-text-secondary"
        >
          {{ readyNote }}
        </div>
      </Loading>
    </div>

    <template #footer>
      <Button
        :disabled="loading || (isStopLinked && !selected.length)"
        :loading="submitting"
        :theme="isDisable ? 'danger' : 'primary'"
        @click="handleSubmit"
      >
        {{ confirmText }}
      </Button>
      <Button
        class="ml-[8px]"
        :disabled="submitting"
        @click="isShow = false"
      >
        {{ $t('取消') }}
      </Button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
  import { computed, defineComponent, h, ref } from 'vue';

  import { Alert, Button, Checkbox, Dialog, InfoBox, Loading, Message, Popover, Tag } from 'bkui-vue';
  import { Copy, Share, Warn } from 'bkui-vue/lib/icon';
  import { useI18n } from 'vue-i18n';
  import { WorkspaceService } from '~/api/modules/v1/workspace';
  import { copyText, showApiErrorMessage } from '~/common/util';
  import StatusDotIcon from '~/components/status-dot-icon.vue';
  import useToLink from '~/composables/use-to-link';

  import type {
    LinkedSystemResOutputObj,
    LinkedSystemResResultOutputObj,
    LinkedSystemResUsedByWorkspaceOutputObj,
  } from '~/@types/v1/workspace';

  interface Emits {
    (e: 'done', state: 'Disabled' | 'Ready'): void;
  }

  interface Props {
    /** state：切换空间状态；stopLinked：空间已停用，只补停关联项目 */
    mode?: 'state' | 'stopLinked';
    workspace?: { displayName?: string; id?: string; state?: string };
  }

  const props = withDefaults(defineProps<Props>(), { mode: 'state', workspace: undefined });
  const emit = defineEmits<Emits>();
  const isShow = defineModel<boolean>('isShow', { default: false });

  // 启用失败不会返回成功体，失败资源位于 error.details[].extras 中。
  type EnableError = { error?: { code?: string; details?: EnableErrorDetail[] } };
  type EnableErrorDetail = {
    code?: string;
    extras?: Record<string, string>;
    message?: string;
    module?: string;
  };
  type LinkedSystem = 'bcs' | 'bkci' | 'bkmonitor';
  type LinkedSystemFailReason = 'notFound' | 'permission' | 'unavailable' | 'unknown';
  type LinkedSystemResource = Omit<LinkedSystemResOutputObj, 'system'> & {
    system: LinkedSystem;
    usedByWorkspaces?: LinkedSystemResUsedByWorkspaceOutputObj[];
  };
  type LinkedSystemResult = Omit<LinkedSystemResResultOutputObj, 'reason' | 'system'> & {
    reason?: LinkedSystemFailReason;
    system: LinkedSystem;
  };
  const { t } = useI18n();
  const { handleToLink } = useToLink();

  const SYSTEM_LABEL: Record<LinkedSystem, string> = {
    bkci: t('蓝盾'),
    bcs: t('容器项目'),
    bkmonitor: t('监控'),
  };
  const SYSTEM_LINK: Record<LinkedSystem, string> = {
    bkci: 'devops',
    bcs: 'bcs',
    bkmonitor: 'monitor',
  };
  // 第三方报错的措辞和语言不固定，主文案按归类给出处理办法，原文只放进详情
  const FAIL_REASON_TEXT: Record<LinkedSystemFailReason, string> = {
    notFound: t('项目在对应平台已不存在'),
    permission: t('没有该项目的管理权限，请联系项目管理员'),
    unavailable: t('平台暂时无法响应，请稍后重试'),
    unknown: t('平台返回错误，请到对应平台查看'),
  };

  function renderImpact(isEnableAction: boolean, hasSuccessfulItems: boolean) {
    // InfoBox 在独立的应用里渲染，用不了 i18n-t 组件，只能拆开译文自己插入加粗片段
    const stayEnabled = t('保持启用');
    const handleFailed = isEnableAction ? t('先到对应平台处理失败项目') : t('到对应平台手动停用');
    const highlights = isEnableAction
      ? hasSuccessfulItems
        ? [stayEnabled, handleFailed]
        : [handleFailed]
      : [stayEnabled, handleFailed];
    const sentence = isEnableAction
      ? hasSuccessfulItems
        ? t('启用成功的项目{0}。启用失败的项目请{1}，再重新启用空间。', ['{0}', '{1}'])
        : t('启用失败的项目请{0}，再重新启用空间。', ['{0}'])
      : t('停用失败的项目{0}，可以{1}。', ['{0}', '{1}']);
    const pieces = sentence.split(/(\{[01]\})/).map(part => {
      const index = ['{0}', '{1}'].indexOf(part);
      return index < 0 ? part : h('strong', { class: 'font-bold bkms-text-title' }, highlights[index]);
    });
    return h('div', { class: ['mb-[16px]', 'bkms-bg-page px-[16px] py-[12px]'] }, pieces);
  }

  const RESULT_GRID = 'grid grid-cols-[minmax(0,1fr)_120px] gap-x-[16px] px-[16px]';
  const EMPTY_STATE_CLASS =
    'mt-[12px] flex items-center justify-center h-[72px] text-[12px] bkms-text-secondary bkms-bg-subtle';

  // bkTooltips 会把内容转成 innerHTML，按钮点击会丢。失败详情用 Popover，复制按钮才能点。
  const FailStatus = defineComponent({
    name: 'LinkedSystemResourceFailStatus',
    props: {
      label: { type: String, required: true },
      success: { type: Boolean, required: true },
      reasonText: { type: String, default: '' },
      detail: { type: String, default: '' },
      requestLine: { type: String, default: '' },
    },
    setup(props) {
      function renderStatus() {
        return h('span', { class: 'inline-flex items-center bkms-text-body' }, [
          h(StatusDotIcon, { icon: props.success ? 'normal' : 'abnormal' }),
          h(
            'span',
            { class: props.success ? '' : 'border-b border-dashed border-b-bkms-neutral-3 cursor-pointer' },
            props.label,
          ),
        ]);
      }
      return () => {
        if (props.success || !props.reasonText) return renderStatus();
        const copyValue = [props.reasonText, props.detail, props.requestLine].filter(Boolean).join('\n');
        return h(
          Popover,
          { placement: 'top', theme: 'popover-dark-translucent', width: 360 },
          {
            default: renderStatus,
            content: () =>
              h('div', { class: 'relative break-all whitespace-pre-wrap pr-[24px] leading-[20px]' }, [
                h('div', props.reasonText),
                props.detail && h('div', { class: 'mt-[4px] text-bkms-navy-5' }, props.detail),
                props.requestLine && h('div', { class: 'mt-[4px] text-bkms-navy-5' }, props.requestLine),
                h(Copy, {
                  class:
                    'absolute right-0 top-[2px] cursor-pointer text-[14px] text-bkms-navy-5 hover:bkms-text-inverse',
                  title: t('复制'),
                  onClick: (event: Event) => {
                    event.stopPropagation();
                    copyText(copyValue);
                  },
                }),
              ]),
          },
        );
      };
    },
  });

  function renderResultRow(item: LinkedSystemResult, isEnableAction: boolean) {
    const statusText = item.success
      ? isEnableAction
        ? t('启用成功')
        : t('停用成功')
      : isEnableAction
        ? t('启用失败')
        : t('停用失败');
    return h('div', { class: [RESULT_GRID, 'items-center py-[8px] text-[12px] leading-[20px] even:bkms-bg-subtle'] }, [
      h('div', { class: 'min-w-0' }, [
        h('div', { class: 'bkms-text-title' }, SYSTEM_LABEL[item.system]),
        h(
          'div',
          { class: 'flex min-w-0' },
          item.reason === 'notFound'
            ? [h('span', { class: 'min-w-0 truncate bkms-text-secondary' }, item.name || item.id)]
            : [
                h(
                  'span',
                  {
                    class:
                      'inline-flex max-w-full min-w-0 cursor-pointer items-center bkms-text-secondary hover:bkms-text-brand',
                    onClick: () => item.id && handleToLink(SYSTEM_LINK[item.system], item.id),
                  },
                  [
                    h('span', { class: 'truncate' }, item.name || item.id),
                    h(Share, { class: 'ml-[4px] shrink-0 bkms-text-brand' }),
                  ],
                ),
              ],
        ),
      ]),
      h(FailStatus, {
        label: statusText,
        success: !!item.success,
        reasonText: item.success ? '' : FAIL_REASON_TEXT[item.reason || 'unknown'],
        detail: item.detail || '',
        requestLine: !item.success && item.requestID ? t('请求 ID：{0}', [item.requestID]) : '',
      }),
    ]);
  }

  function renderResults(results: LinkedSystemResult[], targetState: 'Disabled' | 'Ready') {
    const isEnableAction = targetState === 'Ready';
    // 失败的项目排在前面，先看到要处理的
    const sorted = [...results].sort((a, b) => Number(a.success) - Number(b.success));
    const successLabel = isEnableAction ? t('启用成功') : t('停用成功');
    const failedLabel = isEnableAction ? t('启用失败') : t('停用失败');
    const successCount = results.filter(item => item.success).length;
    const failedCount = results.length - successCount;
    const table = h('div', { class: 'overflow-hidden rounded-bkms-control border border-solid bkms-line-light' }, [
      h('div', { class: [RESULT_GRID, 'bg-bkms-neutral-6 py-[6px] bkms-text-title'] }, [
        h('span', [
          t('关联项目'),
          '：',
          successLabel,
          '：',
          h('span', { class: 'text-bkms-success-2' }, String(successCount)),
          h('span', { class: 'ml-[8px]' }, [
            failedLabel,
            '：',
            h('span', { class: 'text-bkms-danger-2' }, String(failedCount)),
          ]),
        ]),
      ]),
      h(
        'div',
        { class: 'max-h-[240px] overflow-y-auto' },
        sorted.map(item => renderResultRow(item, isEnableAction)),
      ),
    ]);
    const impact = renderImpact(isEnableAction, successCount > 0);
    return h('div', { class: 'text-left text-[14px] leading-[22px] bkms-text-body' }, [impact, table]);
  }

  const isStopLinked = computed(() => props.mode === 'stopLinked');
  const isDisable = computed(() => isStopLinked.value || props.workspace?.state !== 'Disabled');
  const isEnable = computed(() => !isDisable.value);
  const copy = computed(() => {
    if (isStopLinked.value) {
      return {
        title: t('停用关联项目'),
        alertTheme: 'info',
        notice: t('空间已停用。关联已停用的项目不可用，启用空间时一并启用。'),
        section: t('关联项目'),
        sectionTip: t('随空间创建的项目已默认勾选，绑定的已有项目请确认没有其他团队在用。'),
        empty: t('该空间没有关联项目'),
      };
    }
    if (isDisable.value) {
      return {
        title: t('确认停用空间？'),
        alertTheme: 'warning',
        notice: t('停用后将无法使用，请谨慎操作！'),
        section: t('同时停用关联项目'),
        sectionTip: t('随空间创建的已默认勾选。绑定的已有项目请确认没有其他团队在用，未勾选的保持启用。'),
        empty: t('该空间没有关联项目，只停用空间'),
      };
    }
    return {
      title: t('确认启用空间？'),
      alertTheme: 'info',
      notice: t('启用后将恢复该空间的所有功能'),
      section: t('将同时启用以下关联项目'),
      sectionTip: t('空间依赖这些项目，全部启用成功后空间才会启用。'),
      empty: t('该空间没有关联项目，只启用空间'),
    };
  });
  const workspaceName = computed(() => props.workspace?.displayName || '');
  const workspaceId = computed(() => props.workspace?.id || '');

  const loading = ref(false);
  const loadFailed = ref(false);
  const submitting = ref(false);
  const projects = ref<LinkedSystemResource[]>([]);
  const selected = ref<LinkedSystem[]>([]);

  const rows = computed(() => {
    // 停用模式展示全部资源；启用模式展示所有待启用且平台支持启停的资源。
    // 启用接口会处理平台支持启停且状态不是 Ready 的资源，Unknown 和 inUse 也需要纳入。
    const list = isDisable.value
      ? projects.value
      : projects.value.filter(item => item.state !== 'Ready' && item.blockedReason !== 'unsupported');
    // 接口按蓝盾、监控、容器排序；这里再兜底确保容器项目始终排在最后。
    const sortedList = [...list].sort((left, right) => Number(left.system === 'bcs') - Number(right.system === 'bcs'));
    return sortedList.map(item => {
      const unsupported = item.system === 'bcs' || item.blockedReason === 'unsupported';
      const actionable = isDisable.value ? item.state === 'Ready' : item.state !== 'Ready';
      const blocked = actionable && !unsupported && !!item.blockedReason;
      const selectable = actionable && !unsupported && !blocked;
      // 蓝盾停用后会清理流水线产物，仅在项目被选中时提示
      const cleanupWarning =
        item.system === 'bkci' && isDisable.value && selectable && selected.value.includes(item.system);
      return { ...item, blocked, selectable, hint: getRowHint(item, unsupported, blocked, selectable), cleanupWarning };
    });
  });

  function getInUseHint(usedByWorkspaces?: LinkedSystemResUsedByWorkspaceOutputObj[]): string {
    const workspaces = (usedByWorkspaces || [])
      .map(workspace => t('空间「{0}」（{1}）', [workspace.displayName || workspace.id || '--', workspace.id || '--']))
      .join('、');
    return t('{0}还在使用这个项目，不能随本空间停用', [workspaces]);
  }

  function getRowHint(item: LinkedSystemResource, unsupported: boolean, blocked: boolean, selectable: boolean): string {
    if (unsupported) return t('不支持停用，空间停用后保持原状');
    if (item.blockedReason === 'inUse') return getInUseHint(item.usedByWorkspaces);
    if (blocked) return item.blockedReason || '';
    if (item.state === 'Unknown') return FAIL_REASON_TEXT.unknown;
    if (selectable && isDisable.value && item.origin === 'bound')
      return t('新建空间前已存在，停用后其他使用它的团队也会受影响');
    return '';
  }

  // 启用时不逐行列出启用中的项目，只用一句话交代，避免和要启用的项目混在一起
  const readyNote = computed(() => {
    if (!isEnable.value) return '';
    const names = projects.value.filter(item => item.state === 'Ready').map(item => SYSTEM_LABEL[item.system]);
    return names.length ? t('{0}已在启用中，无需处理', [names.join('、')]) : '';
  });

  // 启用空间必须带上全部已停用的关联项目，否则空间的功能用不了
  const submitSystems = computed(() => (isEnable.value ? rows.value.map(row => row.system) : selected.value));

  const confirmText = computed(() => {
    const count = submitSystems.value.length;
    if (isStopLinked.value) return count ? t('停用 {0} 个项目', [count]) : t('停用');
    if (isDisable.value) return count ? t('停用空间和 {0} 个项目', [count]) : t('只停用空间');
    return count ? t('启用空间和 {0} 个项目', [count]) : t('只启用空间');
  });

  // 将后端错误详情转换成结果列表，复用停用失败时的展示和平台跳转逻辑。
  function getEnableFailureResults(error: unknown): LinkedSystemResult[] {
    const details = (error as EnableError)?.error?.details || [];
    return details.flatMap(detail => {
      const system = isLinkedSystem(detail.module) ? detail.module : undefined;
      if (!system) return [];
      const extras = detail.extras || {};
      return [
        {
          system,
          id: extras.id,
          name: extras.name,
          success: false,
          reason: isLinkedSystemFailReason(extras.reason) ? extras.reason : 'unknown',
          detail: detail.message,
          requestID: extras.requestID,
        },
      ];
    });
  }

  function handleShown() {
    projects.value = [];
    selected.value = [];
    loadProjects();
  }

  async function handleSubmit() {
    if (!props.workspace?.id) return;
    const targetState = isDisable.value ? 'Disabled' : 'Ready';
    const systems = submitSystems.value;
    const count = systems.length;
    submitting.value = true;
    try {
      // 停用接口即使单个平台失败也返回 200；启用接口任一资源失败则直接返回错误。
      let results: LinkedSystemResult[] = [];
      if (isStopLinked.value) {
        const res = await WorkspaceService.disableWorkspaceLinkedSystemRes({
          workspaceID: props.workspace.id,
          linkedSystemResources: systems.filter(system => system !== 'bcs'),
        });
        results = normalizeResults(res?.linkedSystemResources);
      } else {
        const res = await WorkspaceService.setWorkspaceState(
          {
            workspaceID: props.workspace.id,
            state: targetState,
            ...(targetState === 'Disabled' ? { linkedSystemResources: systems } : {}),
          },
          { interceptorErr: targetState !== 'Ready', needStatus: true },
        );
        results = normalizeResults(res?.linkedSystemResources);
      }

      isShow.value = false;
      if (results.some(item => !item.success)) {
        showResults(results, targetState);
      } else if (isStopLinked.value) {
        Message({ theme: 'success', message: t('{0} 个关联项目已停用', [count]) });
      } else {
        const message = count
          ? targetState === 'Disabled'
            ? t('空间已停用，{0} 个关联项目已一起停用', [count])
            : t('空间已启用，{0} 个关联项目已一起启用', [count])
          : targetState === 'Disabled'
            ? t('空间已停用')
            : t('空间已启用');
        Message({ theme: 'success', message });
      }
      emit('done', targetState);
    } catch (error) {
      if (targetState === 'Ready') {
        const results = getEnableFailureResults(error);
        // 平台权限、不存在、不可用等启用失败都通过 error.details 返回，HTTP 状态可能是 400 或 500。
        if (results.length) {
          isShow.value = false;
          showResults(results, targetState);
        } else {
          showApiErrorMessage(error);
        }
      } else {
        console.error(error);
      }
    } finally {
      submitting.value = false;
    }
  }

  function handleToggle(system: LinkedSystem, checked: boolean) {
    selected.value = checked ? [...selected.value, system] : selected.value.filter(item => item !== system);
  }

  function isLinkedSystem(system?: string): system is LinkedSystem {
    return system === 'bkci' || system === 'bkmonitor' || system === 'bcs';
  }

  function isLinkedSystemFailReason(reason?: string): reason is LinkedSystemFailReason {
    return reason === 'notFound' || reason === 'permission' || reason === 'unavailable' || reason === 'unknown';
  }

  async function loadProjects() {
    if (!props.workspace?.id) return;
    // v1Fetch 已经解包 data，这里直接接收关联资源数组。
    loading.value = true;
    loadFailed.value = false;
    try {
      const resources = await WorkspaceService.listWorkspaceLinkedSystemRes(
        { workspaceID: props.workspace.id },
        { interceptorErr: false },
      );
      projects.value = normalizeResources(resources);
      selected.value = isDisable.value
        ? rows.value.filter(row => row.selectable && row.origin === 'created').map(row => row.system)
        : [];
    } catch (error) {
      console.error(error);
      projects.value = [];
      selected.value = [];
      loadFailed.value = true;
    } finally {
      loading.value = false;
    }
  }

  // 接口字段是可选字符串，过滤未知 system 后再交给模板使用，避免平台映射出现 undefined。
  function normalizeResources(resources: LinkedSystemResOutputObj[] = []): LinkedSystemResource[] {
    return resources.flatMap(item => {
      if (!isLinkedSystem(item.system)) return [];
      return [{ ...item, system: item.system }];
    });
  }

  // 停用成功体和补停成功体共用同一结果结构，统一收窄 reason 后再渲染。
  function normalizeResults(results: LinkedSystemResResultOutputObj[] = []): LinkedSystemResult[] {
    return results.flatMap(item => {
      if (!isLinkedSystem(item.system)) return [];
      return [
        {
          ...item,
          reason: isLinkedSystemFailReason(item.reason) ? item.reason : undefined,
          system: item.system,
        },
      ];
    });
  }

  function showResults(results: LinkedSystemResult[], targetState: 'Disabled' | 'Ready') {
    // 启用时任一项目失败，空间保持停用；停用时空间照常停用，失败项目保持启用
    const enableFailed = targetState === 'Ready';
    const failedCount = results.filter(item => !item.success).length;
    // 停用空间或补停时，标题统一说明未停用成功的关联项目数量。
    const title = enableFailed
      ? t('空间启用失败')
      : failedCount
        ? t('{0} 个关联项目没有停用', [failedCount])
        : t('空间停用成功');
    const box = InfoBox({
      type: enableFailed ? 'danger' : 'warning',
      title,
      width: 480,
      headerAlign: 'center',
      contentAlign: 'left',
      footerAlign: 'center',
      content: renderResults(results, targetState),
      footer: () => h(Button, { theme: 'primary', onClick: () => box.hide() }, () => t('知道了')),
    });
  }
</script>
