/*
 * TencentBlueKing is pleased to support the open source community by making
 * 蓝鲸智云 - 服务治理 (BlueKing Service Governance) available.
 * Copyright (C) Tencent. All rights reserved.
 * Licensed under the MIT License (the "License"); you may not use this file except
 * in compliance with the License. You may obtain a copy of the License at
 *
 *  http://opensource.org/licenses/MIT
 *
 * Unless required by applicable law or agreed to in writing, software distributed under
 * the License is distributed on an "AS IS" BASIS, WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND,
 * either express or implied. See the License for the specific language governing permissions and
 * limitations under the License.
 *
 * We undertake not to change the open source license (MIT license) applicable
 * to the current version of the project delivered to anyone in the future.
 */

/**
 * 构建配置：来源切换与平台构建能力（关联 TEST_SCENARIOS_ROUTES.md S18）
 * V = 8：来源切换、流水线响应乱序、参数加载失败、仓库重试、能力禁用、能力晚到、切换 Dockerfile、单阶段构建。
 * 使用 VTU 验证构建来源侧栏、构建配置侧栏与子组件契约，表单校验、来源选择器及服务端请求打桩。
 */
import { reactive } from 'vue';

import { enableAutoUnmount, flushPromises, shallowMount } from '@vue/test-utils';
import { createPinia } from 'pinia';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import CardRadio from '~/components/card-radio.vue';
import PipelineSelector from '~/components/pipeline-selector.vue';
import ImageModeSelect from '~/pages/application/components/image-mode-select.vue';
import ImageRegistryConfigForm from '~/pages/application/components/image-registry-config-form.vue';
import PipelineParamsForm from '~/pages/application/components/pipeline-params-form.vue';
import BuildConfigEditor from '~/pages/application/detail/app-build/components/build-config-editor.vue';
import BuildProfileEditor from '~/pages/application/detail/app-build/components/build-profile-editor.vue';
import BuildSourceEditor from '~/pages/application/detail/app-build/components/build-source-editor.vue';
import { useSourceProvidersStore } from '~/stores/source-providers';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

import type { PublicView, TagConfigOutputObj } from '~/@types/v1/app';
import type { BuilderData } from '~/pages/application/detail/app-build/components/builder-form';

const mocks = vi.hoisted(() => ({
  clearValidate: vi.fn(),
  validate: vi.fn(),
  getPipelineVariables: vi.fn(),
  getWorkspace: vi.fn(),
  listSourceProviders: vi.fn(),
  updateBuildConfigContent: vi.fn(),
}));
let state: { appID: string; runtime: null | PublicView };

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('~/stores/app-detail', () => ({ useAppDetail: () => state }));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => ({ currentSpace: 'workspace' }) }));
vi.mock('~/api/modules/v1', () => ({
  BkintegrationsBkciService: { getBkCIPipelineVariables: mocks.getPipelineVariables },
}));
vi.mock('~/api/modules/v1/builds', () => ({
  BuildsService: { updateBuildConfigContent: mocks.updateBuildConfigContent },
}));
vi.mock('~/api/modules/v1/workspace', () => ({ WorkspaceService: { getWorkspace: mocks.getWorkspace } }));
vi.mock('~/api/modules/v1/code-repositories', () => ({
  CodeRepositoriesService: { listSourceProviders: mocks.listSourceProviders },
}));
vi.mock('~/composables/use-leave-confirm', () => ({
  default: () => ({
    confirmBox: vi.fn(),
    forceCleanDirtyTag: (callback?: () => void) => callback?.(),
    withPausedWatch: (callback: () => void) => callback(),
  }),
}));

enableAutoUnmount(afterEach);
beforeEach(() => {
  vi.resetAllMocks();
  state = reactive({ appID: 'app-a', runtime: null as null | PublicView });
  mocks.validate.mockResolvedValue(true);
  mocks.getPipelineVariables.mockResolvedValue([]);
  mocks.updateBuildConfigContent.mockResolvedValue({});
  mocks.getWorkspace.mockResolvedValue({});
  mocks.listSourceProviders.mockResolvedValue([{ name: 'TGit', spec: 'bkci_git' }]);
});

function createGlobal() {
  return {
    plugins: [createPinia()],
    mocks: i18nGlobalMocks,
    renderStubDefaultSlot: true,
    stubs: {
      Sideslider: { template: '<div><slot /><slot name="footer" /></div>' },
      Form: {
        template: '<div><slot /></div>',
        setup: () => ({ clearValidate: mocks.clearValidate, validate: mocks.validate }),
      },
      Button: {
        props: ['disabled'],
        template: '<button :disabled="disabled"><slot /></button>',
      },
      GitRepositoryForm: {
        template: '<div />',
        setup: () => ({ ensureReady: async () => true, invalidate: vi.fn() }),
      },
      PipelineParamsForm: {
        props: ['params'],
        template: '<div />',
        setup: () => ({ setData: vi.fn() }),
      },
      BuildProfileEditor: false,
      BuilderPipelineFields: false,
      BuilderRepoFields: false,
      WorkspaceRegistryStatus: false,
    },
    directives: { bkloading: {}, 'bk-tooltips': {} },
  };
}

/** 打开构建配置侧栏，保存请求经真实的构建配置接口层发出。 */
async function openConfigEditor() {
  const config = { id: 'cfg-1', name: 'default', isDefault: true, ...platformConfig() };
  const wrapper = shallowMount(BuildConfigEditor, {
    props: { configs: [config], source: { sourceType: 'codeRepository' } },
    global: createGlobal(),
  });
  wrapper.vm.open('edit', config);
  await flushPromises();
  const editor = wrapper.getComponent(BuildProfileEditor);
  return {
    wrapper,
    editor,
    repo: () => editor.props('builderData').repoBuildConfig!,
    save: () => wrapper.findAll('button').find(button => button.text() === '保存')!,
  };
}

async function openSourceEditor(tagConfig?: TagConfigOutputObj) {
  const builderData = reactive<BuilderData>({ ...platformConfig(), tagConfig });
  const wrapper = shallowMount(BuildSourceEditor, {
    props: { type: 'codeRepository', builderData, isShow: false },
    global: createGlobal(),
  });
  await wrapper.setProps({ isShow: true });
  await flushPromises();
  const getButton = (label: string) => wrapper.findAll('button').find(button => button.text() === label)!;
  const click = async (label: string) => {
    await getButton(label).trigger('click');
    await flushPromises();
  };
  return { wrapper, builderData, click, getButton };
}

function platformConfig() {
  return {
    sourceType: 'codeRepository' as const,
    repoBuildConfig: {
      repoURL: 'repository',
      defaultBranch: 'main',
      dockerfile: '',
      dockerBuildArgs: {},
      imageBuildMode: 'platform',
      platformBuildConfig: {
        builderImage: 'builder:v1',
        runnerImage: 'runner:v1',
        extraFiles: ['data'],
        commands: { build: ['go build'], preBuild: [], runtimeEnv: [], start: './server' },
      },
    },
  };
}

/** 按 JSON 序列化后的实际请求体断言，值为 undefined 的字段不会发出。 */
function savedBody() {
  return JSON.parse(JSON.stringify(mocks.updateBuildConfigContent.mock.lastCall?.[0]));
}

describe('构建配置：切换来源', () => {
  it('当用户切换流水线后旧请求失败时，应保留当前流水线的参数', async () => {
    const previous = Promise.withResolvers<never>();
    mocks.getPipelineVariables.mockReturnValueOnce(previous.promise).mockResolvedValueOnce([{ id: 'branch' }]);
    const { wrapper, click, getButton } = await openSourceEditor();
    await click('流水线');
    const selector = wrapper.getComponent(PipelineSelector);
    selector.vm.$emit('update:modelValue', 'previous');
    await flushPromises();
    expect(getButton('保存').attributes('disabled')).toBeDefined();
    selector.vm.$emit('update:modelValue', 'current');
    await flushPromises();

    previous.reject(new Error('previous request failed'));
    await flushPromises();
    expect(getButton('保存').attributes('disabled')).toBeUndefined();
    expect(wrapper.getComponent(PipelineParamsForm).props('params')).toEqual([{ id: 'branch' }]);
  });

  it('当用户选择的流水线参数加载失败时，应阻止保存，改选无参数流水线后可保存', async () => {
    mocks.getPipelineVariables.mockRejectedValueOnce(new Error('load failed'));
    const { wrapper, builderData, click, getButton } = await openSourceEditor();
    await click('流水线');
    const selector = wrapper.getComponent(PipelineSelector);
    selector.vm.$emit('update:modelValue', 'failed');
    await flushPromises();
    expect(getButton('保存').attributes('disabled')).toBeDefined();
    expect(wrapper.emitted('confirm')).toBeUndefined();
    selector.vm.$emit('update:modelValue', 'empty');
    await flushPromises();
    await click('保存');
    expect(wrapper.emitted('confirm')).toHaveLength(1);
    expect(builderData.pipelineBuildConfig).toEqual({ pipelineID: 'empty', params: {} });
  });

  it('当用户切换构建来源时，应只提交当前配置，切回镜像仓库后不恢复密码', async () => {
    state.runtime = { mods: { platformBuild: { supported: true } } };
    const tagConfig = { type: 'semver' };
    const { wrapper, builderData, click } = await openSourceEditor(tagConfig);
    // 父组件保存失败时侧栏保持打开，允许切换来源重新提交
    const save = async () => {
      await click('保存');
      return JSON.parse(JSON.stringify(builderData));
    };

    const image = {
      name: 'registry.example.com/team/app',
      useWorkspaceCredential: false,
      username: 'reader',
      password: 'new',
    };
    await click('镜像仓库');
    const fields = wrapper.getComponent(ImageRegistryConfigForm);
    expect(fields.props('modelValue')).toEqual({ name: '', useWorkspaceCredential: true });
    fields.vm.$emit('update:modelValue', image);
    expect(await save()).toEqual({
      sourceType: 'imageRegistry',
      imageBuildConfig: image,
      repoBuildConfig: null,
      pipelineBuildConfig: null,
      tagConfig: null,
    });

    await click('流水线');
    wrapper.getComponent(PipelineSelector).vm.$emit('update:modelValue', 'pipeline-a');
    await flushPromises();
    expect(await save()).toEqual({
      sourceType: 'pipeline',
      pipelineBuildConfig: { pipelineID: 'pipeline-a', params: {} },
      repoBuildConfig: null,
      imageBuildConfig: null,
      tagConfig: null,
    });

    await click('源码仓库');
    expect(await save()).toEqual({
      sourceType: 'codeRepository',
      repoBuildConfig: platformConfig().repoBuildConfig,
      pipelineBuildConfig: null,
      imageBuildConfig: null,
      tagConfig,
    });
    expect(wrapper.emitted('confirm')).toHaveLength(3);
    expect(wrapper.emitted('update:isShow')).toBeUndefined();

    useSourceProvidersStore().loaded = true;
    await flushPromises();
    expect(wrapper.text()).not.toContain('源码仓库');
    expect(wrapper.getComponent(ImageRegistryConfigForm).props('modelValue')).toEqual({ ...image, password: '' });
  });
});

describe('构建配置：平台通用构建能力', () => {
  it('空间仓库查询失败时保留已存镜像，重试成功后再初始化选择器', async () => {
    state.runtime = { mods: { platformBuild: { supported: true } } };
    mocks.getWorkspace.mockRejectedValueOnce(new Error('load failed'));
    const { wrapper, repo, save } = await openConfigEditor();
    expect(wrapper.text()).toContain('镜像仓库加载失败');
    expect(wrapper.findComponent(ImageModeSelect).exists()).toBe(false);
    expect(save().attributes('disabled')).toBeDefined();

    mocks.getWorkspace.mockResolvedValueOnce({ imageRegistry: { registry: 'registry.example.com/team' } });
    await wrapper
      .findAll('button')
      .find(button => button.text() === '重试')!
      .trigger('click');
    await flushPromises();
    expect(wrapper.getComponent(ImageModeSelect).props('repoInfo')?.repositoryAddress).toBe(
      'registry.example.com/team',
    );
    expect(repo()).toEqual(platformConfig().repoBuildConfig);
    expect(save().attributes('disabled')).toBeUndefined();
  });

  it('不支持时保留禁用选项，打开侧栏不改写已有平台构建配置', async () => {
    state.runtime = { mods: { platformBuild: { supported: false } } };
    const { wrapper, repo } = await openConfigEditor();

    expect(repo()).toEqual(platformConfig().repoBuildConfig);
    expect(wrapper.findComponent(CardRadio).props('options')).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ value: 'platform', disabled: true, disabledTip: '当前应用不支持平台通用构建' }),
        expect.objectContaining({ value: 'repositoryDockerfile' }),
      ]),
    );
  });

  it('能力晚到或刷新为不支持时保留原配置，并阻止保存', async () => {
    const { repo, save } = await openConfigEditor();
    state.runtime = { mods: { platformBuild: { supported: true } } };
    await flushPromises();
    state.runtime = { mods: { platformBuild: { supported: false } } };
    await flushPromises();

    expect(repo()).toEqual(platformConfig().repoBuildConfig);
    expect(save().attributes('disabled')).toBeDefined();
    await save().trigger('click');
    expect(mocks.validate).not.toHaveBeenCalled();
    expect(mocks.updateBuildConfigContent).not.toHaveBeenCalled();
  });

  it('用户主动改为仓库 Dockerfile 后可以保存', async () => {
    state.runtime = { mods: { platformBuild: { supported: false } } };
    const { wrapper, editor, repo, save } = await openConfigEditor();
    wrapper.findComponent(CardRadio).vm.$emit('update:modelValue', 'repositoryDockerfile');
    await flushPromises();
    repo().dockerfile = 'Dockerfile';
    expect(save().attributes('disabled')).toBeUndefined();
    // 连点保存只发出一次请求，也只通知父页面刷新一次
    await Promise.all([save().trigger('click'), save().trigger('click')]);
    await flushPromises();

    expect(mocks.validate).toHaveBeenCalledOnce();
    expect(mocks.updateBuildConfigContent).toHaveBeenCalledOnce();
    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(editor.props('isShow')).toBe(false);
    expect(savedBody()).toEqual({
      appID: 'app-a',
      configID: 'cfg-1',
      name: 'default',
      tagConfig: null,
      codeRepo: {
        defaultBranch: 'main',
        dockerBuildArgs: {},
        dockerfile: 'Dockerfile',
        imageBuildMode: 'repositoryDockerfile',
      },
    });
  });

  it('单阶段 Python 隐藏构建镜像与打包额外文件，留空产物目录不写入默认值，保存时清理残留字段', async () => {
    state.runtime = {
      language: 'python',
      mods: { platformBuild: { supported: true, props: { requiresBuilderImage: false } } },
    };
    const { wrapper, repo, save } = await openConfigEditor();

    expect(wrapper.findAllComponents(ImageModeSelect).map(c => c.props('type'))).toEqual(['runner']);
    expect(wrapper.text()).not.toContain('打包额外文件');
    const placeholders = wrapper.findAll('input-stub').map(node => node.attributes('placeholder'));
    expect(placeholders).toContain('/app');
    expect(placeholders).toContain('留空则自动识别 uv.lock / poetry.lock / requirements.txt 安装依赖');
    expect(repo().platformBuildConfig).not.toHaveProperty('artifactDir');

    const artifactDirInput = wrapper.find('input-stub[placeholder="/app"]');
    await artifactDirInput.trigger('clear');
    expect(mocks.clearValidate).toHaveBeenCalledWith('repoBuildConfig.platformBuildConfig.artifactDir');

    repo().platformBuildConfig!.artifactDir = ' /custom ';
    await save().trigger('click');
    await flushPromises();

    expect(wrapper.emitted('saved')).toHaveLength(1);
    expect(savedBody().codeRepo.platformBuildConfig).toMatchObject({
      artifactDir: '/custom',
      builderImage: '',
      runnerImage: 'runner:v1',
      extraFiles: [],
    });
  });
});
