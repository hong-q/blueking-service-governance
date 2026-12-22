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
 * 场景级测试：部署表单的多份构建配置。
 * 覆盖快速部署、实例页部署的默认配置、联动分支和推荐 Tag、提交参数、单份配置回归，
 * 以及部署侧滑、快速部署和灰度弹窗打开时刷新构建配置。
 */
import { defineComponent, ref } from 'vue';

import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, waitFor } from '@testing-library/vue';
import { flushPromises } from '@vue/test-utils';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppBuildConfigs } from '~/composables/use-app-build-configs';
import GrayDialog from '~/pages/application/detail/deploy/instance-list/components/actions/gray-dialog.vue';
import FullUpdate from '~/pages/application/detail/deploy/instance-list/full-update.vue';
import QuicklyDeployForm from '~/pages/application/detail/deploy/quickly-deploy-form.vue';
import QuicklyDeploy from '~/pages/application/detail/deploy/quickly-deploy.vue';

import { i18nGlobalMocks, I18nTStub } from '../helpers/mock-i18n';
import { installVxeShims } from '../helpers/mock-table';

/* eslint-disable vue/one-component-per-file */

const harness = vi.hoisted(() => ({
  build: vi.fn(),
  create: vi.fn(),
  listBuildConfigs: vi.fn(),
  listTags: vi.fn(),
  recommend: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', async () => (await import('../helpers/mock-router')).createRouterMock());
vi.mock('bkui-vue', async importOriginal => ({
  ...(await importOriginal<object>()),
  Message: vi.fn(),
}));
vi.mock('~/api/modules/build-configs', () => ({ BuildConfigsService: { list: harness.listBuildConfigs } }));
vi.mock('~/api/modules/bkmsserver', () => ({
  ApiServerService: { GetRecommendedImageTag: harness.recommend, ListDeployableImageTags: harness.listTags },
}));
vi.mock('~/api/modules/v1', () => ({
  GpaService: { getAppEnvGPAConfig: vi.fn().mockResolvedValue({ enabled: false }) },
  InstanceService: { updateAppInstances: vi.fn() },
}));
vi.mock('~/api/modules/v1/release-strategies', () => ({
  ReleaseStrategiesService: { listReleaseStrategies: vi.fn().mockResolvedValue([]) },
}));
vi.mock('~/pages/application/detail/deploy/use-deploy', () => ({
  useDeployAPIs: () => ({
    createDeployDirectly: harness.create,
    buildAndCreateDeploy: harness.build,
    listDeployRecords: vi.fn().mockResolvedValue({ results: [{ imageTag: 'repo:old-tag' }] }),
    listLatestDeployRecords: vi.fn().mockResolvedValue({ hasDeployRecord: true, status: 'deployed' }),
  }),
}));
vi.mock('~/pages/application/detail/deploy/use-deploy-precheck', async () => {
  const { ref: createRef } = await import('vue');
  return {
    useDeployPrecheck: () => ({
      precheck: vi.fn().mockResolvedValue(true),
      cancelDeploy: vi.fn(),
      federationMismatches: createRef([]),
      isShowPrecheckDialog: createRef(false),
      missingRequiredClusterAddons: createRef([]),
      precheckEnvName: createRef('stag'),
      undefinedVars: createRef([]),
      unsupportedComponents: createRef([]),
    }),
  };
});
vi.mock('~/pages/application/detail/deploy/instance-list/composables/use-instance-action-context', () => ({
  runActionSuccess: vi.fn(),
  useInstanceActionContext: () => ({}),
}));
vi.mock('~/composables/use-app-visible-envs', () => ({
  useAppVisibleEnvs: () => ({ checkDeployEnv: () => true, getEnvDeployDisabledReason: () => '' }),
}));
vi.mock('~/composables/use-space-role-permission', () => ({
  useSpaceRolePermission: () => ({ getPermission: () => ({ allowed: true, message: '' }) }),
}));
vi.mock('~/composables/use-leave-confirm', () => ({
  default: () => ({
    confirmBox: vi.fn().mockResolvedValue(true),
    forceCleanDirtyTag: (callback?: () => void) => callback?.(),
    withPausedWatch: (callback: () => void) => callback(),
  }),
}));
vi.mock('~/stores/app-detail', () => ({
  useAppDetail: () => ({
    appID: 'app-a',
    appType: 'trpc',
    appDetail: {
      buildConfig: { sourceType: 'codeRepository', repoBuildConfig: { defaultBranch: 'main', repoAlias: 'repo' } },
    },
  }),
}));
vi.mock('~/stores/space', () => ({ useSpaceStore: () => ({ currentSpace: 'ws-1' }) }));
vi.mock('~/stores/trpc-deploy', () => ({
  useTrpcDeployStore: () => ({ curEnvItem: { name: 'stag', type: 'staging' } }),
}));
vi.mock('~/pages/application/components/build-config-select.vue', () => ({
  default: {
    props: ['configs', 'modelValue'],
    emits: ['update:modelValue'],
    template: `<div data-testid="build-config-select" :data-value="modelValue">
      <button v-for="item in configs" :key="item.id" type="button" @click="$emit('update:modelValue', item.id)">选择 {{ item.name }}</button>
    </div>`,
  },
}));
vi.mock('~/components/code-revision/code-revision-field.vue', async () => {
  const { defineComponent: createComponent } = await import('vue');
  return {
    default: createComponent({
      props: { modelValue: { type: String, default: '' } },
      emits: ['confirm', 'update:modelValue'],
      methods: {
        prepare(preferred: string) {
          this.$emit('update:modelValue', preferred);
          this.$emit('confirm');
          return preferred;
        },
      },
      template: '<output data-testid="revision">{{ modelValue }}</output>',
    }),
  };
});
vi.mock('~/pages/application/detail/components/view-build-log/build-log-panel.vue', () => ({
  default: { template: '<div>构建日志</div>' },
}));

const QuickHarness = defineComponent({
  components: { QuicklyDeployForm },
  setup() {
    const form = ref<InstanceType<typeof QuicklyDeployForm>>();
    return { form };
  },
  template: `<div>
    <QuicklyDeployForm ref="form" env-name="stag" env-type="staging" :precheck-before-submit="false" use-provided-env />
    <button type="button" @click="form.reset(1)">重置表单</button>
    <button type="button" @click="form.submit({ name: 'stag' })">提交部署</button>
  </div>`,
});

const FullHarness = defineComponent({
  components: { FullUpdate },
  setup: () => ({ isShow: ref(false) }),
  template: `<div>
    <button type="button" @click="isShow = true">打开部署</button>
    <FullUpdate v-model:is-show="isShow" :effective-replicas="1" />
  </div>`,
});

const GrayHarness = defineComponent({
  components: { GrayDialog },
  setup() {
    // 模拟部署页已先加载构建配置
    useAppBuildConfigs();
    return { visible: ref(false) };
  },
  template: `<div>
    <button type="button" @click="visible = !visible">切换灰度</button>
    <GrayDialog v-model:visible="visible" env-name="stag" :instances="[]" />
  </div>`,
});

const QuickSliderHarness = defineComponent({
  components: { QuicklyDeploy },
  setup() {
    useAppBuildConfigs();
    return { isShow: ref(false) };
  },
  template: `<div>
    <button type="button" @click="isShow = true">打开快速部署</button>
    <QuicklyDeploy v-model:is-show="isShow" :effective-replicas="1" />
  </div>`,
});

type Entry = '实例页部署' | '快速部署';
const global = {
  mocks: i18nGlobalMocks,
  components: { 'i18n-t': I18nTStub },
  directives: { 'bk-tooltips': {} },
  stubs: { EnvVarPrecheckDialog: true },
};

function config(id: string, defaultBranch: string, isDefault = false) {
  return { id, name: id, isDefault, repoBuildConfig: { defaultBranch } };
}

const multiConfigs = [config('default', 'main', true), config('gpu', 'gpu-branch')];

async function expectSource(id: string, revision: string) {
  await waitFor(() => expect(screen.getByTestId('build-config-select')).toHaveAttribute('data-value', id));
  await waitFor(() => expect(screen.getByTestId('revision')).toHaveTextContent(revision));
  await waitFor(() => expect(tagInput()).toHaveValue(`${id}-${revision}`));
}

function filters() {
  return [...document.querySelectorAll('.image-select-filter')].map(item => item.textContent?.trim());
}

async function mountForm(entry: Entry) {
  render(entry === '快速部署' ? QuickHarness : FullHarness, { global });
  await flushPromises();
  expect(harness.listBuildConfigs).toHaveBeenCalledOnce();
  if (entry === '实例页部署') {
    await userEvent.click(screen.getByRole('button', { name: '打开部署' }));
    await screen.findByRole('radio', { name: '镜像+配置' });
    await flushPromises();
  }
}

async function openImageSelect() {
  await waitFor(() => expect(document.querySelector('.image-select-wrapper')).toBeInTheDocument());
  await userEvent.click(document.querySelector('.image-select-wrapper .bk-select-trigger')!);
  await waitFor(() => expect(filters().length).toBeGreaterThan(0));
}

async function submit(entry: Entry) {
  const button = screen.getByRole('button', { name: entry === '快速部署' ? '提交部署' : '部署' });
  await waitFor(() => expect(button).toBeEnabled());
  await userEvent.click(button);
}

async function switchToSource() {
  await userEvent.click(screen.getByRole('button', { name: '从源码构建' }));
  await screen.findByTestId('revision');
}

function tagInput() {
  return screen.getByText('镜像 Tag', { exact: true }).closest('.bk-form-item')!.querySelector('input')!;
}

installVxeShims();
Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  harness.listBuildConfigs.mockReset().mockResolvedValue(multiConfigs);
  harness.build.mockResolvedValue({ buildID: 'build-1', status: 'running' });
  harness.create.mockResolvedValue({});
  harness.listTags.mockImplementation(async ({ buildConfigID }: { buildConfigID?: string }) => {
    const results = multiConfigs
      .map(item => ({ tag: `tag-${item.id}`, buildConfigID: item.id, buildConfigName: item.name }))
      .filter(item => !buildConfigID || item.buildConfigID === buildConfigID);
    return { count: String(results.length), results };
  });
  harness.recommend.mockImplementation(
    async ({ buildConfigID, revision }: { buildConfigID?: string; revision: string }) =>
      `${buildConfigID || 'app'}-${revision}`,
  );
});

describe.each<Entry>(['快速部署', '实例页部署'])('%s：多份构建配置', entry => {
  it('当从源码构建时，应默认选中默认配置，切换配置后联动分支和推荐 Tag 并提交所选配置', async () => {
    await mountForm(entry);
    expect(screen.queryByTestId('build-config-select')).not.toBeInTheDocument();

    await switchToSource();
    await expectSource('default', 'main');

    await fireEvent.click(screen.getByRole('button', { name: '选择 gpu' }));
    await expectSource('gpu', 'gpu-branch');

    await submit(entry);
    await waitFor(() => expect(harness.build).toHaveBeenCalledOnce());
    expect(harness.build.mock.calls[0][0]).toMatchObject({
      buildConfigID: 'gpu',
      imageTag: 'gpu-gpu-branch',
      revision: 'gpu-branch',
      revisionType: 'branch',
    });
  });

  it('当只有一份构建配置时，应保持原有表单且不提交构建配置', async () => {
    harness.listBuildConfigs.mockResolvedValue([multiConfigs[0]]);
    await mountForm(entry);
    await switchToSource();
    await waitFor(() => expect(tagInput()).toHaveValue('app-main'));
    expect(screen.queryByTestId('build-config-select')).not.toBeInTheDocument();

    await submit(entry);
    await waitFor(() => expect(harness.build).toHaveBeenCalledOnce());
    expect(harness.build.mock.calls[0][0]).not.toHaveProperty('buildConfigID');
  });

  it('当使用已构建镜像部署时，应按配置筛选镜像且提交时不携带构建配置', async () => {
    await mountForm(entry);
    await openImageSelect();
    expect(filters()).toEqual(['全部', 'default', 'gpu']);
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));
    await userEvent.click(document.querySelector('.bk-select-option')!);

    await submit(entry);
    await waitFor(() => expect(harness.create).toHaveBeenCalledOnce());
    expect(harness.create.mock.calls[0][0]).toMatchObject({ imageTag: 'tag-gpu' });
    expect(harness.create.mock.calls[0][0]).not.toHaveProperty('buildConfigID');
  });
});

describe('部署入口：构建配置刷新与重置', () => {
  it('当打开实例页部署侧滑时，应只刷新一次构建配置并同步到镜像下拉框', async () => {
    render(FullHarness, { global });
    await flushPromises();
    harness.listBuildConfigs.mockResolvedValue([...multiConfigs, config('cpu', 'cpu-branch')]);

    await userEvent.click(screen.getByRole('button', { name: '打开部署' }));
    await openImageSelect();
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'gpu', 'cpu']));
    expect(harness.listBuildConfigs).toHaveBeenCalledTimes(2);
  });

  it('当实例页部署切换更新内容再切回时，应恢复默认配置及其分支和推荐 Tag', async () => {
    await mountForm('实例页部署');
    await switchToSource();
    await fireEvent.click(screen.getByRole('button', { name: '选择 gpu' }));
    await expectSource('gpu', 'gpu-branch');

    await userEvent.click(screen.getByRole('radio', { name: '仅配置' }));
    await userEvent.click(screen.getByRole('radio', { name: '镜像+配置' }));
    await expectSource('default', 'main');
  });

  it('当构建配置列表晚于切换到源码构建返回时，应补上默认配置并联动分支和推荐 Tag', async () => {
    let release!: (value: unknown) => void;
    harness.listBuildConfigs.mockReturnValueOnce(
      new Promise(resolve => {
        release = resolve;
      }),
    );
    await mountForm('快速部署');
    await switchToSource();
    expect(screen.queryByTestId('build-config-select')).not.toBeInTheDocument();

    release([config('primary', 'release', true), config('gpu', 'gpu-branch')]);
    await expectSource('primary', 'release');
  });

  it('当重置快速部署表单时，应只刷新一次构建配置并清空镜像筛选', async () => {
    await mountForm('快速部署');
    await openImageSelect();
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    harness.listBuildConfigs.mockResolvedValue([...multiConfigs, config('cpu', 'cpu-branch')]);
    await fireEvent.click(screen.getByRole('button', { name: '重置表单' }));
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'gpu', 'cpu']));
    expect(harness.listBuildConfigs).toHaveBeenCalledTimes(2);
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });

  it('当首次打开快速部署侧滑时，应刷新一次构建配置并同步到镜像下拉框', async () => {
    render(QuickSliderHarness, { global });
    await flushPromises();
    expect(harness.listBuildConfigs).toHaveBeenCalledOnce();
    harness.listBuildConfigs.mockResolvedValue([...multiConfigs, config('cpu', 'cpu-branch')]);

    await userEvent.click(screen.getByRole('button', { name: '打开快速部署' }));
    await openImageSelect();
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'gpu', 'cpu']));
    expect(harness.listBuildConfigs).toHaveBeenCalledTimes(2);
  });

  it('当打开灰度弹窗时，应刷新构建配置并清空上次的镜像筛选', async () => {
    render(GrayHarness, { global });
    await flushPromises();
    const toggle = screen.getByRole('button', { name: '切换灰度' });
    expect(harness.listBuildConfigs).toHaveBeenCalledOnce();

    harness.listBuildConfigs.mockResolvedValue([...multiConfigs, config('arm', 'arm-branch')]);
    await fireEvent.click(toggle);
    await waitFor(() => expect(harness.listBuildConfigs).toHaveBeenCalledTimes(2));
    await openImageSelect();
    expect(filters()).toEqual(['全部', 'default', 'gpu', 'arm']);
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    await fireEvent.click(toggle);
    harness.listBuildConfigs.mockResolvedValue([...multiConfigs, config('cpu', 'cpu-branch')]);
    await fireEvent.click(toggle);
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'gpu', 'cpu']));
    expect(harness.listBuildConfigs).toHaveBeenCalledTimes(3);
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });
});
