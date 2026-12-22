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
  <BuildProfileEditor
    v-model:builder-data="editingData"
    v-model:is-show="showEditor"
    :app-name="appDetailStore.appDetail?.name"
    :existing-names="otherNames"
    :language="appDetailStore.appDetail?.language"
    :original-image-name="originalImageName"
    :original-image-username="originalImageUsername"
    :saving="saving"
    :show-name="showName"
    :subtitle="editorSubtitle"
    :title="editorTitle"
    :type="editingType"
    @confirm="handleSave"
  />
</template>

<script setup lang="ts">
  import { computed, ref } from 'vue';

  import { Message } from 'bkui-vue';
  import { cloneDeep } from 'lodash-es';
  import { useI18n } from 'vue-i18n';
  import { type BuildSourceOutputObj, type UpdateBuildConfigRequest } from '~/@types/v1/builds';
  import {
    type BuildConfigProfile,
    BUILD_CONFIG_NAME_MAX_LENGTH,
    BuildConfigsService,
  } from '~/api/modules/build-configs';
  import { appendTraceId } from '~/api/trace-id';
  import { normalizeTagConfig } from '~/composables/use-tag-config';
  import { createImageBuildConfig, serializeImageBuildConfig } from '~/pages/application/image-build-config';
  import { useAppDetail } from '~/stores/app-detail';

  import BuildProfileEditor from './build-profile-editor.vue';
  import { createDefaultRepoConfig } from './builder-form';

  import type { BuilderData, BuilderType } from './builder-form';

  type EditingData = BuilderData;
  type EditorMode = 'copy' | 'create' | 'edit';

  /** 只有一份配置时名称不展示，第一份配置用这个名称兜底 */
  const FIRST_CONFIG_NAME = 'default';

  const props = defineProps<{ configs: BuildConfigProfile[]; source?: BuildSourceOutputObj | null }>();
  const emit = defineEmits<{ saved: [] }>();

  const { t } = useI18n();
  const appDetailStore = useAppDetail();

  const showEditor = ref(false);
  const saving = ref(false);
  const editorMode = ref<EditorMode>('create');
  const editingID = ref('');
  /** 打开编辑时记下的配置名，不跟表单里正在改的名称走 */
  const editingSubtitle = ref('');
  const editingData = ref<EditingData>({});
  const editingType = ref<BuilderType>('codeRepository');
  const originalImageName = ref('');
  const originalImageUsername = ref('');

  /** 保存后应用里会有多份配置时才需要名称区分 */
  const showName = computed(() => (editorMode.value === 'edit' ? props.configs.length > 1 : props.configs.length > 0));
  /** 编辑时标题后始终标明打开时的原配置名；新建和复制还没有这份身份 */
  const editorSubtitle = computed(() => (editorMode.value === 'edit' ? editingSubtitle.value : ''));
  const editorTitle = computed(
    () =>
      ({
        create: props.configs.length ? t('新增构建配置') : t('新建构建配置'),
        edit: t('编辑构建配置'),
        copy: props.configs.length === 1 ? t('新增构建配置') : t('克隆构建配置'),
      })[editorMode.value],
  );
  /** 编辑时排除自身，避免原名被判为重名 */
  const otherNames = computed(() =>
    props.configs.filter(item => editorMode.value !== 'edit' || item.id !== editingID.value).map(item => item.name),
  );

  /** 生成不重名的副本名称，超长时截断原名 */
  function copyName(name: string) {
    const names = new Set(props.configs.map(item => item.name));
    for (let i = 1; ; i++) {
      const suffix = i === 1 ? '-copy' : `-copy${i}`;
      const candidate = `${name.slice(0, BUILD_CONFIG_NAME_MAX_LENGTH - suffix.length)}${suffix}`;
      if (!names.has(candidate)) return candidate;
    }
  }

  /** 应用级来源。单份配置只能沿用这个来源。 */
  const appSourceType = computed(() => {
    const sourceType = props.source?.sourceType || props.configs.find(item => item.isDefault)?.sourceType;
    if (sourceType === 'pipeline' || sourceType === 'imageRegistry') return sourceType;
    return 'codeRepository';
  });

  /** 新配置沿用应用共用的代码库，用户通常只改镜像和命令 */
  function createDraft(): EditingData {
    const base = props.configs.find(item => item.isDefault)?.repoBuildConfig;
    const sourceRepo = props.source?.codeRepo;
    return {
      name: '',
      sourceType: 'codeRepository',
      pipelineBuildConfig: undefined,
      repoBuildConfig: {
        ...createDefaultRepoConfig(),
        type: sourceRepo?.type || base?.type || '',
        repoURL: sourceRepo?.repoURL || base?.repoURL || '',
        repoAlias: sourceRepo?.repoAlias || base?.repoAlias || '',
        defaultBranch: base?.defaultBranch || '',
        sourceDir: base?.sourceDir || '',
      },
    };
  }

  async function handleSave() {
    if (saving.value) return;
    saving.value = true;
    const data = editingData.value;
    const name = data.name || FIRST_CONFIG_NAME;
    const tagConfig = normalizeTagConfig(data.tagConfig);
    const request =
      data.sourceType === 'imageRegistry' || editingType.value === 'imageRegistry'
        ? BuildConfigsService.saveWhole(
            {
              appID: appDetailStore.appID,
              codeRepo: null,
              image: serializeImageBuildConfig(data.imageBuildConfig || { name: '' }, originalImageUsername.value),
              pipeline: null,
              sourceType: 'imageRegistry',
              tagConfig: null,
            } as unknown as UpdateBuildConfigRequest,
            { interceptorErr: false, needStatus: true },
          )
        : data.sourceType === 'pipeline' || editingType.value === 'pipeline'
          ? BuildConfigsService.saveWhole(
              {
                appID: appDetailStore.appID,
                codeRepo: null,
                image: null,
                pipeline: data.pipelineBuildConfig,
                sourceType: 'pipeline',
                tagConfig,
              } as unknown as UpdateBuildConfigRequest,
              { interceptorErr: false, needStatus: true },
            )
          : editorMode.value === 'edit'
            ? BuildConfigsService.update(
                {
                  appID: appDetailStore.appID,
                  codeRepo: data.repoBuildConfig || undefined,
                  configID: editingID.value,
                  name,
                  tagConfig,
                },
                { interceptorErr: false, needStatus: true },
              )
            : BuildConfigsService.create(
                {
                  appID: appDetailStore.appID,
                  codeRepo: data.repoBuildConfig || undefined,
                  name,
                  tagConfig,
                },
                { interceptorErr: false, needStatus: true },
              );
    const ok = await request
      .then(() => true)
      .catch(err => {
        Message({
          theme: 'error',
          message: appendTraceId(
            err?.status === 409 ? t('已有同名配置「{0}」，请换一个名称', [name]) : err?.error?.message || t('保存失败'),
            err?.traceId,
          ),
        });
        return false;
      })
      .finally(() => {
        saving.value = false;
      });
    if (!ok) return;
    Message({ theme: 'success', message: editorMode.value === 'edit' ? t('配置已保存') : t('配置已创建') });
    showEditor.value = false;
    emit('saved');
  }

  function open(mode: EditorMode, row?: BuildConfigProfile) {
    if (appSourceType.value === 'imageRegistry' && mode !== 'edit') {
      Message({ theme: 'warning', message: t('镜像仓库来源仅支持单份构建配置') });
      return;
    }
    if (appSourceType.value === 'pipeline' && mode !== 'edit') {
      Message({ theme: 'warning', message: t('流水线来源仅支持单份构建配置') });
      return;
    }
    let data: EditingData;
    if (mode === 'create' || !row) data = createDraft();
    // 从唯一一份配置新增第二份时，原配置名用户从没见过，让用户自己起名
    else if (mode === 'copy') data = toEditingData(row, props.configs.length === 1 ? '' : copyName(row.name));
    else data = toEditingData(row);
    editorMode.value = row ? mode : 'create';
    editingID.value = mode === 'edit' && row ? row.id : '';
    editingSubtitle.value = mode === 'edit' && row ? row.name : '';
    editingType.value = appSourceType.value;
    originalImageName.value = data.imageBuildConfig?.name || '';
    originalImageUsername.value = data.imageBuildConfig?.username || '';
    editingData.value = { ...data, sourceType: editingType.value };
    showEditor.value = true;
  }

  function toEditingData(row: BuildConfigProfile, name = row.name): EditingData {
    const { id: _id, isDefault: _isDefault, updatedAt: _updatedAt, updatedBy: _updatedBy, ...config } = cloneDeep(row);
    return {
      ...config,
      imageBuildConfig: config.imageBuildConfig?.name ? createImageBuildConfig(config.imageBuildConfig) : undefined,
      name,
    };
  }

  defineExpose({ open });
</script>
