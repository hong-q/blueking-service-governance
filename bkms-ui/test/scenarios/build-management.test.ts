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

import { defineComponent, h } from 'vue';

/**
 * 场景级测试：构建管理（路径清单见 docs/vitest/guides/TEST_SCENARIOS_ROUTES.md S18）
 *
 * 覆盖：基本信息只读展示并前往构建管理；Helm 在基本信息、tRPC 在构建管理保留、清除、切换或回填空间凭证；
 * 制品页跳转后落到构建配置 Tab 并修正保存镜像；空间仓库查询失败与重试；禁用构建、打开执行配置。
 *
 * 说明：构建历史为列表（vxe），本场景聚焦「构建入口」的判定与弹层；
 * CodeRevisionField 为重型子件，使用与宿主 wiring 对齐的契约 stub；FlexRow 仅保留 left 插槽。
 */
import userEvent from '@testing-library/user-event';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/vue';
import { createPinia } from 'pinia';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { i18nGlobalMocks, I18nTStub } from '../helpers/mock-i18n';
import { installVxeShims } from '../helpers/mock-table';

import type * as BuildConfigsModule from '~/api/modules/build-configs';

/* eslint-disable vue/one-component-per-file -- 场景测试需多个 defineComponent 桩组件分别 stub 重型子件 */
// 页面含 vxe 构建历史表格，需先装垫片（同 S14/S9）
vi.mock('@blueking/table', async () => {
  const { tableMockFactory } = await import('../helpers/mock-table');
  return tableMockFactory();
});

beforeAll(() => {
  installVxeShims();
});

const harness = vi.hoisted(() => {
  const query: Record<string, string> = {};
  const state = {
    sourceType: 'imageRegistry' as string,
    pendingBuilderSource: null as null | string,
    consumePendingBuilderSource: vi.fn(),
    fetchAppDetail: vi.fn(),
    listBuildRecords: vi.fn().mockResolvedValue({ results: [] }),
    listBuildConfigs: vi.fn().mockResolvedValue([]),
    listCodeRepositories: vi.fn().mockResolvedValue({ count: 0, results: [] }),
    getBuildSource: vi.fn().mockResolvedValue({ sourceType: 'codeRepository' }),
    appType: 'trpc' as string,
    runtime: null as null | { language?: string; mods?: Record<string, unknown> },
    getWorkspace: vi.fn().mockResolvedValue({}),
    /** ImageModeSelect 每次挂载时的 repoInfoLoading */
    selectorMounts: [] as boolean[],
    updateBuildConfig: vi.fn().mockResolvedValue({}),
    createConfig: vi.fn().mockResolvedValue({}),
    updateConfigContent: vi.fn().mockResolvedValue({}),
    updateSource: vi.fn().mockResolvedValue({}),
    removeConfig: vi.fn().mockResolvedValue({}),
    createBuild: vi.fn().mockResolvedValue({}),
    listBranches: null as ((params: { page: number; repositoryID: string }) => Promise<unknown>) | null,
    query,
    push: vi.fn(),
    replace: vi.fn(),
  };
  state.consumePendingBuilderSource.mockImplementation(() => {
    state.pendingBuilderSource = null;
  });
  state.replace.mockImplementation((to: { query?: Record<string, string> }) => {
    const next = to.query ?? {};
    Object.keys(state.query).forEach(key => {
      delete state.query[key];
    });
    Object.assign(state.query, next);
  });
  return state;
});

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', async () => {
  const { createRouterMock } = await import('../helpers/mock-router');
  return createRouterMock({
    route: {
      path: '/ws-1/app/app-a/detail/app-build',
      name: 'app-build',
      params: { space: 'ws-1' },
      query: harness.query,
    },
    push: harness.push,
    replace: harness.replace,
  });
});
vi.mock('~/api/modules/v1', async () => {
  const { createAnyServiceMock } = await import('../helpers/mock-service');
  return {
    BuildsService: {
      createBuild: harness.createBuild,
      listBuildRecords: harness.listBuildRecords,
      updateBuildConfig: harness.updateBuildConfig,
    },
    // 流水线参数接口返回数组
    BkintegrationsBkciService: new Proxy(createAnyServiceMock('BkintegrationsBkciService', []) as object, {
      get: (target, prop) =>
        prop === 'listBkCIRepositoryBranches' && harness.listBranches
          ? harness.listBranches
          : Reflect.get(target, prop),
    }),
  };
});
vi.mock('~/api/modules/build-configs', () => ({
  BUILD_CONFIG_NAME_MAX_LENGTH: 32,
  BuildConfigsService: {
    list: harness.listBuildConfigs,
    getSource: harness.getBuildSource,
    // 流水线和镜像仓库整包保存，实际调用的就是更新构建配置接口
    saveWhole: harness.updateBuildConfig,
    create: harness.createConfig,
    update: harness.updateConfigContent,
    updateSource: harness.updateSource,
    remove: harness.removeConfig,
  },
}));
vi.mock('~/api/modules/v1/code-repositories', () => ({
  CodeRepositoriesService: {
    listCodeRepositories: harness.listCodeRepositories,
    listSourceProviders: vi.fn().mockResolvedValue([]),
    testCodeRepositoryConnectivity: vi.fn().mockResolvedValue({}),
  },
}));
vi.mock('~/api/modules/v1/workspace', () => ({ WorkspaceService: { getWorkspace: harness.getWorkspace } }));
vi.mock('~/api/modules/bkmsserver', async () => {
  const { createAnyServiceMock } = await import('../helpers/mock-service');
  // 页面经 use-recommend-tag 拉取推荐镜像 tag，需 mock 否则发起真实请求
  return { ApiServerService: createAnyServiceMock('ApiServerService') };
});
vi.mock('~/stores/app-detail', () => ({
  useAppDetail: () => ({
    appID: 'app-a',
    get appType() {
      return harness.appType;
    },
    loading: false,
    get runtime() {
      return harness.runtime;
    },
    get pendingBuilderSource() {
      return harness.pendingBuilderSource;
    },
    consumePendingBuilderSource: harness.consumePendingBuilderSource,
    fetchAppDetail: harness.fetchAppDetail,
    appDetail: { buildConfig: { sourceType: harness.sourceType }, workspaceID: 'ws-1' },
    updateAppName: vi.fn(),
    updateAppID: vi.fn(),
  }),
}));
beforeEach(() => {
  vi.clearAllMocks();
  harness.sourceType = 'imageRegistry';
  harness.listBranches = null;
  harness.appType = 'trpc';
  harness.runtime = null;
  harness.selectorMounts.length = 0;
  harness.getWorkspace.mockResolvedValue({});
  harness.pendingBuilderSource = null;
  Object.keys(harness.query).forEach(key => {
    delete harness.query[key];
  });
  // restoreMocks 会清掉 hoisted 里的实现，每个用例重新挂上保存与路由写回。
  harness.updateBuildConfig.mockResolvedValue({});
  harness.createConfig.mockResolvedValue({});
  harness.updateConfigContent.mockResolvedValue({});
  harness.updateSource.mockResolvedValue({});
  harness.removeConfig.mockResolvedValue({});
  harness.createBuild.mockResolvedValue({});
  harness.listBuildRecords.mockResolvedValue({ results: [] });
  harness.listBuildConfigs.mockResolvedValue([]);
  harness.listCodeRepositories.mockResolvedValue({ count: 0, results: [] });
  harness.getBuildSource.mockImplementation(() => Promise.resolve({ sourceType: harness.sourceType }));
  harness.fetchAppDetail.mockResolvedValue({ buildConfig: { sourceType: harness.sourceType } });
  harness.consumePendingBuilderSource.mockImplementation(() => {
    harness.pendingBuilderSource = null;
  });
  harness.replace.mockImplementation((to: { query?: Record<string, string> }) => {
    const next = to.query ?? {};
    Object.keys(harness.query).forEach(key => {
      delete harness.query[key];
    });
    Object.assign(harness.query, next);
  });
});

const CREDENTIAL_ACTIONS = ['保留', '清除', '切换为空间', '回填空间'];

/** 在已打开的镜像仓库表单里执行对应的凭证操作。 */
async function editCredential(user: ReturnType<typeof userEvent.setup>, action: string) {
  if (action === '回填空间') {
    expect(await screen.findByRole('radio', { name: '使用空间仓库凭证' })).toBeChecked();
    return;
  }
  const username = await screen.findByDisplayValue('reader');
  if (action === '清除') await user.clear(username);
  if (action === '切换为空间') {
    await user.click(screen.getByRole('radio', { name: '使用空间仓库凭证' }));
    expect(screen.queryByDisplayValue('reader')).not.toBeInTheDocument();
  }
}

function expectedImage(action: string) {
  return {
    name: 'registry.example.com/team/app',
    useWorkspaceCredential: action === '切换为空间' || action === '回填空间',
    ...(action === '保留' ? { username: 'reader' } : {}),
    ...(action === '清除' ? { username: '', password: '' } : {}),
  };
}

/** 渲染基本信息页，平台代码源里包含一个普通 Git 仓库类型。 */
async function renderInfoPage() {
  const { default: trpcInfo } = await import('~/pages/application/detail/base-info/trpc/trpc-info.vue');
  const { useSourceProvidersStore } = await import('~/stores/source-providers');
  const pinia = createPinia();
  useSourceProvidersStore(pinia).providers = [{ name: 'Git', spec: 'bare_git' }];
  const options = {
    global: {
      plugins: [pinia],
      mocks: i18nGlobalMocks,
      stubs: {
        BkmsContent: {
          props: ['title'],
          template: '<div><button>{{ title }}</button><slot name="action" /><slot /></div>',
        },
        FieldItem: {
          props: ['emptyPlaceholder', 'fieldValue', 'value'],
          template: '<div :data-field="fieldValue"><slot name="value">{{ value || emptyPlaceholder }}</slot></div>',
        },
        DeleteAppDialog: true,
      },
    },
  };
  return render(trpcInfo as never, options as never);
}

async function renderPage(
  sourceProviders: { name: string; spec: string }[] = [],
  extraStubs: Record<string, unknown> = {},
) {
  const { default: buildManagement } = await import('~/pages/application/detail/app-build/build-management.vue');
  const { useSpaceStore } = await import('~/stores/space');
  const pinia = createPinia();
  useSpaceStore(pinia).currentSpace = 'ws-1';
  if (sourceProviders.length) {
    const { useSourceProvidersStore } = await import('~/stores/source-providers');
    Object.assign(useSourceProvidersStore(pinia), { loaded: true, providers: sourceProviders });
  }
  const options = {
    global: {
      plugins: [pinia],
      mocks: i18nGlobalMocks,
      stubs: {
        CodeRevisionField: defineComponent({
          name: 'CodeRevisionFieldStub',
          setup(_, { expose }) {
            expose({
              containsTarget: () => false,
              dismissIfOutside: () => undefined,
              hidePopover: () => undefined,
              prepare: (preferred = '') => preferred,
              reset: () => undefined,
            });
            return () => h('div', { 'data-testid': 'code-revision-field' });
          },
        }),
        FlexRow: defineComponent({
          name: 'FlexRowStub',
          setup(_, { slots }) {
            return () => h('div', slots.left?.());
          },
        }),
        ImageModeSelect: defineComponent({
          name: 'ImageModeSelectStub',
          props: { repoInfoLoading: Boolean },
          setup(props) {
            harness.selectorMounts.push(props.repoInfoLoading);
            return () => h('div');
          },
        }),
        PipelineSelector: {
          emits: ['update:modelValue'],
          template: `<div><button v-for="id in ['p-1', 'p-2']" :key="id" type="button" @click="$emit('update:modelValue', id)">选择 {{ id }}</button></div>`,
        },
        Skeleton: {
          props: ['loading'],
          template: '<div><slot v-if="!loading" /><slot v-else name="loading" /></div>',
        },
        ...extraStubs,
      },
    },
  };
  return render(buildManagement as never, options as never);
}

function savedImage(action: string) {
  const name = 'registry.example.com/team/app';
  return action === '回填空间' ? { name, useWorkspaceCredential: true } : { name, username: 'reader' };
}

describe('基本信息：Helm 编辑镜像凭证', () => {
  it.each(CREDENTIAL_ACTIONS)('当用户%s镜像凭证时，应按选择保存并刷新详情', async action => {
    const { default: helmInfo } = await import('~/pages/application/detail/base-info/helm/helm-info.vue');
    const user = userEvent.setup();
    const image = savedImage(action);
    harness.fetchAppDetail.mockResolvedValue({
      type: 'helm',
      buildConfig: { sourceType: 'imageRegistry', imageBuildConfig: image },
    });
    const options = {
      global: {
        plugins: [createPinia()],
        mocks: i18nGlobalMocks,
        stubs: {
          BkmsContent: {
            props: ['title'],
            template: '<div><button @click="$emit(\'edit\')">{{ title }}</button><slot /></div>',
          },
          HelmSourceConfigSideslider: true,
          DeleteAppDialog: true,
        },
      },
    };
    render(helmInfo as never, options as never);
    expect(await screen.findByText(image.name)).toBeVisible();
    expect(screen.getByText(action === '回填空间' ? '空间仓库凭证' : '自定义凭证')).toBeVisible();
    await user.click(screen.getByRole('button', { name: '构建配置' }));
    await editCredential(user, action);
    await user.click(await screen.findByRole('button', { name: '确定' }));
    await waitFor(() => expect(harness.fetchAppDetail).toHaveBeenCalledTimes(2));
    expect(harness.updateBuildConfig.mock.calls[0]).toStrictEqual([
      { appID: 'app-a', sourceType: 'imageRegistry', image: expectedImage(action), tagConfig: null },
    ]);
  });
});

describe('基本信息：构建配置只读展示', () => {
  const gitConfig = (repoURL: string) => ({
    id: 'cfg-1',
    name: 'default',
    isDefault: true,
    sourceType: 'codeRepository',
    repoBuildConfig: { type: 'Git', repoAlias: 'team/app', repoURL, defaultBranch: 'master' },
  });

  it('当代码库是普通 Git 仓库时，应展示已保存的仓库账号', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([gitConfig('https://git.example.com/team/app.git')]);
    harness.listCodeRepositories.mockResolvedValue({
      count: 1,
      results: [{ alias: 'team/app', type: 'Git', hasCredential: true, username: 'git-reader' }],
    });
    await renderInfoPage();
    expect(await screen.findByText('git-reader')).toBeVisible();
    expect(screen.getByText('https://git.example.com/team/app.git')).toBeVisible();
  });

  it('当普通 Git 仓库地址为空时，应提示未填写', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([gitConfig('')]);
    await renderInfoPage();
    expect(await screen.findByText('未填写')).toBeVisible();
  });

  it('当构建配置列表加载失败时，应由请求层报错并沿用应用详情里的配置', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockRejectedValue({ error: { code: 'INTERNAL_ERROR' } });
    harness.fetchAppDetail.mockResolvedValue({ buildConfig: gitConfig('https://git.example.com/team/app.git') });
    await renderInfoPage();
    expect(await screen.findByText('https://git.example.com/team/app.git')).toBeVisible();
    expect(screen.queryByText(/暂未配置构建配置/)).not.toBeInTheDocument();
    // 未关闭请求层的统一报错
    expect(harness.listBuildConfigs).toHaveBeenCalledWith({ appID: 'app-a' });
  });

  it('当构建配置列表和应用详情都加载失败时，字段应显示为 --，不提示没有配置', async () => {
    harness.listBuildConfigs.mockRejectedValue({ error: { code: 'INTERNAL_ERROR' } });
    harness.fetchAppDetail.mockResolvedValue(null);
    await renderInfoPage();
    expect(await screen.findByText('源码仓库')).toBeVisible();
    expect(screen.getAllByText('--').length).toBeGreaterThan(0);
    expect(screen.queryByText(/暂未配置构建配置/)).not.toBeInTheDocument();
  });

  it.each([
    ['codeRepository', '前往新建'],
    ['imageRegistry', '前往设置'],
    ['pipeline', '前往设置'],
  ])('当 %s 来源没有构建配置时，应引导「%s」', async (sourceType, action) => {
    harness.fetchAppDetail.mockResolvedValue({ buildConfig: { sourceType } });
    await renderInfoPage();
    expect(await screen.findByText(/暂未配置构建配置/)).toBeVisible();
    await userEvent.click(screen.getByRole('button', { name: action }));
    expect(harness.push).toHaveBeenCalledWith(expect.objectContaining({ query: { activeTab: 'configs' } }));
  });

  it('当存在多份配置时，应可用键盘切换，前往构建管理时只跳到构建配置 Tab', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([
      gitConfig('https://git.example.com/team/app.git'),
      {
        ...gitConfig('https://git.example.com/team/app.git'),
        id: 'cfg-2',
        name: 'gpu',
        isDefault: false,
        repoBuildConfig: { type: 'Git', repoURL: 'https://git.example.com/team/app.git', defaultBranch: 'gpu-branch' },
      },
    ]);
    await renderInfoPage();
    const gpuTag = await screen.findByRole('button', { name: 'gpu' });
    expect(gpuTag).toHaveAttribute('aria-pressed', 'false');
    gpuTag.focus();
    await userEvent.keyboard('{Enter}');
    expect(await screen.findByText('gpu-branch')).toBeVisible();
    expect(gpuTag).toHaveAttribute('aria-pressed', 'true');
    screen.getByRole('button', { name: /default/ }).focus();
    await userEvent.keyboard(' ');
    expect(await screen.findByText('master')).toBeVisible();

    await userEvent.click(gpuTag);
    await userEvent.click(screen.getByRole('button', { name: '前往构建管理' }));
    expect(harness.push).toHaveBeenCalledWith(expect.objectContaining({ query: { activeTab: 'configs' } }));
    // 来源已合并在配置列表里，不再单独请求
    expect(harness.getBuildSource).not.toHaveBeenCalled();
  });

  it('当查看流水线参数时，应跳转并要求直接打开配置侧滑', async () => {
    harness.sourceType = 'pipeline';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'pipeline',
        pipelineBuildConfig: { pipelineID: 'p-1' },
      },
    ]);
    await renderInfoPage();
    await userEvent.click(await screen.findByRole('button', { name: '查看配置' }));
    expect(harness.push).toHaveBeenCalledWith(
      expect.objectContaining({ query: { activeTab: 'configs', configAction: 'edit' } }),
    );
  });

  it('当 tRPC 应用使用空间仓库凭证时，应展示语言和凭证类型，不展示账号', async () => {
    const image = { name: 'registry.example.com/team/app', useWorkspaceCredential: true, username: 'reader' };
    harness.listBuildConfigs.mockResolvedValue([
      { id: 'cfg-1', name: 'default', isDefault: true, sourceType: 'imageRegistry', imageBuildConfig: image },
    ]);
    harness.fetchAppDetail.mockResolvedValue({
      type: 'bkmsApp',
      framework: 'trpc',
      language: 'python',
      buildConfig: { sourceType: 'imageRegistry', imageBuildConfig: image },
    });
    await renderInfoPage();
    expect(await screen.findByText('空间仓库凭证')).toBeVisible();
    expect(screen.getByText('tRPC · Python')).toBeVisible();
    expect(screen.queryByText('reader')).not.toBeInTheDocument();
  });

  it('当应用详情缺少语言时，产物目录默认值应按运行时语言展示', async () => {
    harness.sourceType = 'codeRepository';
    harness.runtime = { language: 'python' };
    const config = gitConfig('https://git.example.com/team/app.git');
    harness.listBuildConfigs.mockResolvedValue([
      { ...config, repoBuildConfig: { ...config.repoBuildConfig, imageBuildMode: 'platform' } },
    ]);
    await renderInfoPage();
    expect(await screen.findByText('/app（默认）')).toBeVisible();
  });
});

describe('构建管理：切换代码库时校验默认分支', () => {
  const providers = [{ name: 'TGit', spec: 'bkci_git' }];
  const repoURL = (alias: string) => `https://git.example.com/${alias}.git`;
  const config = (id: string, defaultBranch: string) => ({
    id,
    name: id,
    isDefault: id === 'default',
    sourceType: 'codeRepository',
    repoBuildConfig: { type: 'TGit', repoAlias: 'old', repoURL: repoURL('old'), defaultBranch, sourceDir: id },
    tagConfig: { type: 'semver' },
  });
  const stubs = {
    GitSelector: {
      props: ['modelValue'],
      emits: ['update:modelValue', 'change'],
      template: `<div><button v-for="alias in ['old', 'next', 'other']" :key="alias" type="button"
        @click="$emit('update:modelValue', 'https://git.example.com/' + alias + '.git'); $emit('change', { alias })">仓库 {{ alias }}</button></div>`,
    },
    'i18n-t': I18nTStub,
  };
  let listBranches: ReturnType<typeof vi.fn>;

  function mockBranches(names: string[]) {
    listBranches.mockImplementation(async ({ page }: { page: number }) =>
      names.slice((page - 1) * 100, page * 100).map(name => ({ name })),
    );
  }

  async function openSource() {
    await renderPage(providers, stubs);
    await screen.findByText('构建来源');
    await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[0]);
    await screen.findByRole('button', { name: '保存' });
  }

  async function chooseBranch(container: HTMLElement, branch: string) {
    await userEvent.click(container.querySelector('.bk-select-trigger')!);
    const option = await waitFor(() => {
      const found = [...document.querySelectorAll<HTMLElement>('.bk-select-popover .bk-select-option')].find(
        item =>
          item.textContent?.trim() === branch &&
          item.closest<HTMLElement>('.bk-select-popover')?.style.display !== 'none',
      );
      expect(found).toBeDefined();
      return found!;
    });
    await userEvent.click(option);
  }

  function save() {
    return userEvent.click(screen.getByRole('button', { name: '保存' }));
  }

  beforeEach(() => {
    harness.sourceType = 'codeRepository';
    harness.query.activeTab = 'configs';
    listBranches = vi.fn();
    harness.listBranches = listBranches as never;
    mockBranches(['main', 'release']);
  });

  it('当切换代码库时，应分页拉取全部分支，只为失效的配置重选并保存新分支', async () => {
    const names = [...Array.from({ length: 100 }, (_, i) => `b${i}`), 'main', 'release'];
    mockBranches(names);
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main'), config('gpu', 'gpu-branch')]);
    await openSource();
    expect(screen.queryByTestId('source-branch-check')).not.toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    const row = await screen.findByTestId('missing-branch-row');
    expect(listBranches.mock.calls.map(([params]) => [params.repositoryID, params.page, params.pageSize])).toEqual([
      ['next', 1, 100],
      ['next', 2, 100],
    ]);
    expect(within(row).getByText('gpu')).toBeInTheDocument();
    expect(within(row).getByText('gpu-branch')).toBeInTheDocument();

    await save();
    expect(await within(row).findByText('请选择默认分支')).toBeInTheDocument();
    expect(harness.updateSource).not.toHaveBeenCalled();

    await chooseBranch(row, 'release');
    await save();
    await waitFor(() => expect(harness.updateConfigContent).toHaveBeenCalledOnce());
    expect(harness.updateSource.mock.calls[0][0].codeRepo).toMatchObject({ repoAlias: 'next' });
    expect(harness.updateConfigContent.mock.calls[0][0]).toMatchObject({
      appID: 'app-a',
      configID: 'gpu',
      name: 'gpu',
      codeRepo: { defaultBranch: 'release', sourceDir: 'gpu' },
      tagConfig: { type: 'semver' },
    });
  });

  it('当保存默认分支时，应使用最新配置内容，只替换默认分支', async () => {
    const stale = config('gpu', 'gpu-branch');
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main'), stale]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    await chooseBranch(await screen.findByTestId('missing-branch-row'), 'release');
    harness.listBuildConfigs.mockResolvedValue([
      config('default', 'main'),
      { ...stale, name: 'gpu-new', repoBuildConfig: { ...stale.repoBuildConfig, sourceDir: 'fresh' }, tagConfig: null },
    ]);
    await save();
    await waitFor(() => expect(harness.updateConfigContent).toHaveBeenCalledOnce());
    expect(harness.updateConfigContent.mock.calls[0][0]).toMatchObject({
      configID: 'gpu',
      name: 'gpu-new',
      codeRepo: { defaultBranch: 'release', sourceDir: 'fresh' },
      tagConfig: null,
    });
  });

  it('当原默认分支都可用时，应只更新代码库', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main'), config('gpu', 'release')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    expect(await screen.findByText('{count} 份构建配置的默认分支在新代码库中均可用，将保留原设置。')).toBeVisible();
    await save();
    await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
    expect(harness.updateSource).toHaveBeenCalledOnce();
    expect(harness.updateConfigContent).not.toHaveBeenCalled();
  });

  it('当多份配置需要重选时，应支持批量设置新默认分支', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'a'), config('gpu', 'b')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    await userEvent.click(await screen.findByTestId('batch-branch-trigger'));
    const popover = (await screen.findByText('批量设置新默认分支')).parentElement!;
    await chooseBranch(popover, 'main');
    await userEvent.click(within(popover).getByRole('button', { name: '确定' }));
    await screen.findByText('已为 {count} 份配置选择新默认分支，保存后生效');
    await save();
    await waitFor(() => expect(harness.updateConfigContent).toHaveBeenCalledTimes(2));
    expect(harness.updateConfigContent.mock.calls.map(([params]) => params.codeRepo.defaultBranch)).toEqual([
      'main',
      'main',
    ]);
  });

  it('当分支列表加载失败时，应禁止保存并支持重试', async () => {
    listBranches.mockRejectedValueOnce(new Error('failed'));
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    expect(await screen.findByText('获取分支列表失败，请重试。')).toBeVisible();
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: '重试' }));
    expect(await screen.findByText('当前构建配置的默认分支在新代码库中可用，将保留原设置。')).toBeVisible();
    expect(screen.getByRole('button', { name: '保存' })).toBeEnabled();
  });

  it('当代码库没有分支时，应禁止保存，重新检测拿到分支后恢复', async () => {
    mockBranches([]);
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    const tip = await screen.findByText('该代码库暂无分支，请先创建分支或选择其他代码库。');
    expect(tip.closest('.bk-alert')).toHaveClass('bk-alert-warning');
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();

    mockBranches(['main']);
    await userEvent.click(screen.getByRole('button', { name: '重新检测' }));
    expect(await screen.findByText('当前构建配置的默认分支在新代码库中可用，将保留原设置。')).toBeVisible();
    expect(screen.getByRole('button', { name: '保存' })).toBeEnabled();
  });

  it('当正在校验默认分支时，应禁止保存', async () => {
    let finish: (list: { name: string }[]) => void = () => undefined;
    listBranches.mockReturnValueOnce(
      new Promise(resolve => {
        finish = resolve;
      }),
    );
    harness.listBuildConfigs.mockResolvedValue([config('default', 'main')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    expect(await screen.findByText('正在校验默认分支…')).toBeVisible();
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();

    finish([{ name: 'main' }]);
    await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).toBeEnabled());
  });

  it('当首次配置代码库时，应直接选择默认分支并写入已有配置', async () => {
    mockBranches(['master', 'release']);
    const item = config('default', 'master');
    harness.listBuildConfigs.mockResolvedValue([
      { ...item, repoBuildConfig: { ...item.repoBuildConfig, repoAlias: '', repoURL: '' } },
    ]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    const check = await screen.findByTestId('source-branch-check');
    await within(check).findByText('默认分支');
    expect(screen.queryByTestId('missing-branch-row')).not.toBeInTheDocument();
    expect(check.querySelector('.bk-select-trigger input')).toHaveValue('');

    await save();
    expect(await within(check).findByText('请选择默认分支')).toBeVisible();
    expect(harness.updateSource).not.toHaveBeenCalled();

    await chooseBranch(check, 'release');
    await save();
    await waitFor(() => expect(harness.updateConfigContent).toHaveBeenCalledOnce());
    expect(harness.updateConfigContent.mock.calls[0][0]).toMatchObject({
      configID: 'default',
      codeRepo: { defaultBranch: 'release' },
    });
  });

  it('当切回原代码库时应隐藏校验，切到其他来源再返回时应沿用已选分支', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'legacy')]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    await chooseBranch(await screen.findByTestId('missing-branch-row'), 'release');

    await userEvent.click(screen.getByRole('button', { name: '仓库 old' }));
    expect(screen.queryByTestId('source-branch-check')).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    await userEvent.click(screen.getByRole('button', { name: '流水线' }));
    await userEvent.click(screen.getByRole('button', { name: '源码仓库' }));

    expect(await screen.findByText('已为当前构建配置选择新默认分支，保存后生效')).toBeVisible();
    expect(listBranches).toHaveBeenCalledOnce();
  });

  it('当部分默认分支保存失败时，应保留侧滑并在重试时只提交失败的配置', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'a'), config('gpu', 'b')]);
    harness.updateConfigContent.mockImplementation(async ({ configID }: { configID: string }) => {
      if (configID === 'gpu') throw { error: { message: '分支保存出错' } };
      return {};
    });
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '仓库 next' }));
    const rows = await screen.findAllByTestId('missing-branch-row');
    await chooseBranch(rows[0], 'main');
    await chooseBranch(rows[1], 'release');
    await save();
    expect(await screen.findByText('代码库已更新，但「{names}」的默认分支保存失败：{reason}')).toBeInTheDocument();

    harness.updateConfigContent.mockReset().mockResolvedValue({});
    const button = screen.getByRole('button', { name: '保存' });
    await waitFor(() => expect(button).not.toHaveClass('is-loading'));
    await userEvent.click(button);
    await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
    expect(harness.updateConfigContent.mock.calls.map(([params]) => params.configID)).toEqual(['gpu']);
  });

  it('当从流水线切到源码仓库时，应选择默认分支并随整包保存提交', async () => {
    harness.sourceType = 'pipeline';
    mockBranches(['master', 'release']);
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'pipeline',
        pipelineBuildConfig: { pipelineID: 'p-1' },
      },
    ]);
    await openSource();
    await userEvent.click(screen.getByRole('button', { name: '源码仓库' }));
    await userEvent.click(await screen.findByRole('button', { name: '仓库 next' }));
    const check = await screen.findByTestId('source-branch-check');
    await within(check).findByText('默认分支');
    expect(check.querySelector('.bk-form-item.is-required')).toBeInTheDocument();
    expect(check.querySelector('.bk-select-trigger input')).toHaveValue('');
    await save();
    expect(await within(check).findByText('请选择默认分支')).toBeVisible();
    expect(harness.updateBuildConfig).not.toHaveBeenCalled();
    await chooseBranch(check, 'release');
    await save();
    await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalledOnce());
    expect(harness.updateBuildConfig.mock.calls[0][0].codeRepo).toMatchObject({
      repoAlias: 'next',
      defaultBranch: 'release',
    });
  });
});

describe('构建管理：普通 Git 仓库的构建来源', () => {
  const providers = [{ name: 'Git', spec: 'bare_git' }];
  const oldURL = 'https://git.example.com/team/app.git';
  const newURL = 'https://git.example.com/team/new.git';
  const gitConfig = (id: string, defaultBranch: string, repoURL = oldURL) => ({
    id,
    name: id,
    isDefault: id === 'default',
    sourceType: 'codeRepository',
    repoBuildConfig: { type: 'Git', repoAlias: 'team/app', repoURL, defaultBranch, sourceDir: id },
    tagConfig: { prefix: id },
  });

  beforeEach(() => {
    harness.sourceType = 'codeRepository';
    harness.query.activeTab = 'configs';
  });

  it('当已保存仓库账号时，构建来源应展示账号', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master')]);
    harness.listCodeRepositories.mockResolvedValue({
      count: 1,
      results: [{ alias: 'team/app', type: 'Git', hasCredential: true, username: 'git-reader' }],
    });
    await renderPage(providers);
    expect(await screen.findByText('git-reader')).toBeVisible();
    expect(screen.getByText('源码仓库')).toBeVisible();
  });

  it('当仓库地址为空时，构建来源应提示未填写', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master', '')]);
    await renderPage(providers);
    expect(await screen.findByText('未填写')).toBeVisible();
  });

  it('当更换代码库时，应只更新代码库，各份配置的默认分支保持不变', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master'), gitConfig('gpu', 'gpu-branch')]);
    await renderPage(providers);
    await screen.findByText('构建来源');
    await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[0]);
    const url = await screen.findByDisplayValue(oldURL);
    await userEvent.clear(url);
    await userEvent.type(url, newURL);
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
    expect(harness.updateSource).toHaveBeenCalledOnce();
    const { codeRepo } = harness.updateSource.mock.calls[0][0];
    expect(codeRepo).toMatchObject({ repoURL: newURL });
    expect(codeRepo).not.toHaveProperty('defaultBranch');
    expect(harness.updateConfigContent).not.toHaveBeenCalled();
    expect(harness.updateBuildConfig).not.toHaveBeenCalled();
  });

  it.each(['codeRepository', 'pipeline', 'imageRegistry'])(
    '当 %s 来源的构建配置列表加载失败时，应显示失败状态且不能新建，刷新成功后恢复',
    async sourceType => {
      harness.sourceType = sourceType;
      harness.listBuildConfigs.mockRejectedValueOnce({ error: { message: 'list failed' } });
      await renderPage(providers);
      expect(await screen.findByText('数据获取异常')).toBeVisible();
      expect(screen.queryByText(/还没有/)).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '新建配置' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '设置构建来源' })).not.toBeInTheDocument();

      await userEvent.click(screen.getByRole('button', { name: '刷新' }));
      await waitFor(() => expect(screen.queryByText('数据获取异常')).not.toBeInTheDocument());
      expect(screen.getByText(/还没有/)).toBeVisible();
    },
  );

  it.each(['pipeline', 'imageRegistry'])(
    '当从 %s 切换为源码仓库时，应只提交仓库 Dockerfile 需要的字段',
    async sourceType => {
      harness.sourceType = sourceType;
      harness.listBuildConfigs.mockResolvedValue([
        {
          id: 'cfg-1',
          name: 'default',
          isDefault: true,
          sourceType,
          ...(sourceType === 'pipeline'
            ? { pipelineBuildConfig: { pipelineID: 'p-1', params: {} } }
            : { imageBuildConfig: savedImage('保留') }),
        },
      ]);
      await renderPage(providers);
      await screen.findByText('构建来源');
      await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[0]);
      await userEvent.click(await screen.findByRole('button', { name: '源码仓库' }));
      await userEvent.type(await screen.findByPlaceholderText(/请输入 HTTP\(S\) 仓库地址/), newURL);
      await userEvent.click(screen.getByRole('button', { name: '保存' }));
      await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalledOnce());
      // 请求体按 JSON 序列化，值为 undefined 的字段不会发出
      const body = JSON.parse(JSON.stringify(harness.updateBuildConfig.mock.calls[0][0]));
      expect(body.sourceType).toBe('codeRepository');
      expect(body.codeRepo).toEqual({
        type: 'Git',
        repoURL: newURL,
        defaultBranch: 'master',
        sourceDir: '',
        dockerfile: '',
        dockerBuildArgs: {},
        imageBuildMode: 'repositoryDockerfile',
      });
    },
  );

  it.each(['编辑来源', '编辑配置', '新建配置'])(
    '当%s时连点保存，应只提交一次，保存中不可关闭，失败后可重试',
    async entry => {
      harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master')]);
      harness.listCodeRepositories.mockResolvedValue({
        count: 1,
        results: [{ alias: 'team/app', type: 'Git', hasCredential: true, username: 'git-reader' }],
      });
      const request = {
        编辑来源: harness.updateSource,
        编辑配置: harness.updateConfigContent,
        新建配置: harness.createConfig,
      }[entry]!;
      let fail: (reason: unknown) => void = () => undefined;
      request.mockReturnValueOnce(
        new Promise((_, reject) => {
          fail = reject;
        }),
      );
      await renderPage(providers);
      await screen.findByText('构建来源');
      if (entry === '新建配置') {
        await userEvent.click(screen.getByRole('button', { name: '新建配置' }));
        await userEvent.type(await screen.findByPlaceholderText(/如 gpu-onnx/), 'gpu');
      } else {
        await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[entry === '编辑来源' ? 0 : 1]);
      }

      // 同一时刻连点，此时按钮还没来得及渲染成加载中
      const save = await screen.findByRole('button', { name: '保存' });
      void fireEvent.click(save);
      void fireEvent.click(save);
      await waitFor(() => expect(request).toHaveBeenCalled());
      // 请求未返回时再点保存和取消
      await fireEvent.click(save);
      await fireEvent.click(screen.getByRole('button', { name: '取消' }));
      await new Promise(resolve => setTimeout(resolve, 100));
      expect(request).toHaveBeenCalledOnce();
      expect(save).toBeInTheDocument();
      expect(save).toHaveClass('is-loading');
      expect(screen.queryByText(/确认离开当前页/)).not.toBeInTheDocument();

      fail({ error: { message: `${entry}出错了` }, traceId: `trace-${entry}` });
      expect(await screen.findByText(`${entry}出错了（Trace ID: trace-${entry}）`)).toBeInTheDocument();
      await waitFor(() => expect(save).not.toHaveClass('is-loading'));
      await fireEvent.click(screen.getByRole('button', { name: '保存' }));
      await waitFor(() => expect(request).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
    },
  );

  it('当仓库 Dockerfile 配置保存失败后，应可切换到平台通用构建', async () => {
    harness.runtime = { mods: { platformBuild: { supported: true } } };
    harness.getWorkspace.mockResolvedValue({ imageRegistry: { registry: 'registry.example.com/team' } });
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master')]);
    harness.updateConfigContent.mockRejectedValueOnce({ error: { message: 'Dockerfile 保存失败' } });
    await renderPage(providers);
    await userEvent.click(within(await screen.findByTestId('table-row')).getByRole('button', { name: '编辑' }));
    const save = await screen.findByRole('button', { name: '保存' });
    await userEvent.click(save);
    expect(await screen.findByText('Dockerfile 保存失败')).toBeInTheDocument();
    await waitFor(() => expect(save).not.toHaveClass('is-loading'));

    // 表单保留的空结构不应进入实际提交给后端的数据
    const { BuildConfigsService: buildConfigsService } =
      await vi.importActual<typeof BuildConfigsModule>('~/api/modules/build-configs');
    const { v1Fetch } = await import('~/api/clients');
    const request = vi.fn().mockResolvedValue({});
    vi.spyOn(v1Fetch, 'put').mockReturnValue(request);
    vi.spyOn(v1Fetch, 'post').mockReturnValue(request);
    const params = harness.updateConfigContent.mock.calls[0][0];
    expect(params.codeRepo.platformBuildConfig).toBeDefined();
    await buildConfigsService.update(params);
    await buildConfigsService.create(params);
    vi.mocked(v1Fetch.put).mockRestore();
    vi.mocked(v1Fetch.post).mockRestore();
    const codeRepo = {
      defaultBranch: 'master',
      dockerBuildArgs: {},
      imageBuildMode: 'repositoryDockerfile',
      sourceDir: 'default',
    };
    // 请求体按 JSON 序列化，值为 undefined 的字段不会发出
    expect(request.mock.calls.map(([body]) => JSON.parse(JSON.stringify(body)).codeRepo)).toEqual([codeRepo, codeRepo]);

    await userEvent.click(screen.getByText('平台通用构建'));
    expect(await screen.findByText('产物目录')).toBeVisible();
  });

  it.each(['取消', '确认切换'])('当多份配置切换为镜像仓库并在弹窗中点%s时，应正确结束保存状态', async action => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master'), gitConfig('gpu', 'gpu-branch')]);
    await renderPage(providers);
    await screen.findByText('构建来源');
    await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[0]);
    await userEvent.click(await screen.findByRole('button', { name: '镜像仓库' }));
    await userEvent.type(await screen.findByPlaceholderText(/请输入镜像仓库/), 'registry.example.com/team/app');
    const save = screen.getByRole('button', { name: '保存' });
    void fireEvent.click(save);
    void fireEvent.click(save);
    // 弹窗是全局单例，上次关闭后可能仍留在 DOM 中，每次重新查询直到本次弹窗显示
    const title = await waitFor(() => {
      const element = screen.getByText(/确认切换构建来源为「镜像仓库」/);
      expect(element).toBeVisible();
      return element;
    });
    const dialog = within(title.closest('.bk-infobox') as HTMLElement);
    await userEvent.click(await dialog.findByText(action));
    await waitFor(() => expect(save).not.toHaveClass('is-loading'));
    if (action === '取消') {
      expect(harness.updateBuildConfig).not.toHaveBeenCalled();
      expect(screen.getByDisplayValue('registry.example.com/team/app')).toBeVisible();
      return;
    }
    await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
    expect(harness.updateBuildConfig).toHaveBeenCalledOnce();
  });

  it.each(['失焦', '保存'])('当产物目录带首尾空格时，应在%s时去掉', async timing => {
    const config = gitConfig('default', 'master');
    harness.runtime = { mods: { platformBuild: { supported: true } } };
    harness.getWorkspace.mockResolvedValue({ imageRegistry: { registry: 'registry.example.com/team' } });
    harness.listBuildConfigs.mockResolvedValue([
      {
        ...config,
        repoBuildConfig: {
          ...config.repoBuildConfig,
          imageBuildMode: 'platform',
          platformBuildConfig: { artifactDir: '/data/old', runnerImage: 'registry.example.com/team/runner:v1' },
        },
      },
    ]);
    await renderPage(providers);
    await userEvent.click(within(await screen.findByTestId('table-row')).getByRole('button', { name: '编辑' }));
    const input = await screen.findByDisplayValue('/data/old');
    await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).toBeEnabled());
    // fireEvent 点击不会触发失焦，可单独验证保存时的处理
    await fireEvent.update(input, '  /data/new  ');
    if (timing === '失焦') {
      await fireEvent.blur(input);
      expect(input).toHaveValue('/data/new');
      return;
    }
    expect(input).toHaveValue('  /data/new  ');
    await fireEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(harness.updateConfigContent).toHaveBeenCalledOnce());
    expect(harness.updateConfigContent.mock.calls[0][0].codeRepo.platformBuildConfig.artifactDir).toBe('/data/new');
  });

  /** Dropdown 弹层在 jsdom 下不挂载，就地渲染菜单内容。 */
  const dropdownStubs = {
    Dropdown: { template: '<div><slot /><slot name="content" /></div>' },
    DropdownMenu: { template: '<div><slot /></div>' },
    DropdownItem: { template: '<div><slot /></div>' },
  };

  async function confirmDelete(name: string) {
    const row = (await screen.findAllByTestId('table-row')).find(item => within(item).queryByText(name))!;
    await userEvent.click(within(row).getByText('删除'));
    // 弹窗是全局单例，等到本次确认框显示
    const title = await waitFor(() => {
      const element = screen.getByText('确认删除该构建配置？');
      expect(element).toBeVisible();
      return element;
    });
    await userEvent.click(within(title.closest('.bk-infobox') as HTMLElement).getByRole('button', { name: '删除' }));
  }

  it('当确认删除非默认构建配置时，应删除该配置并刷新列表', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master'), gitConfig('gpu', 'gpu-branch')]);
    await renderPage(providers, dropdownStubs);
    await screen.findAllByTestId('table-row');
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master')]);
    await confirmDelete('gpu');
    await waitFor(() => expect(screen.getAllByTestId('table-row')).toHaveLength(1));
    expect(harness.removeConfig).toHaveBeenCalledExactlyOnceWith(
      { appID: 'app-a', configID: 'gpu' },
      { interceptorErr: false, needStatus: true },
    );
    expect(harness.listBuildRecords).not.toHaveBeenCalled();
    expect(harness.fetchAppDetail).toHaveBeenCalled();
    expect(await screen.findByText('删除成功')).toBeInTheDocument();
  });

  it('当删除构建配置失败时，应提示失败原因和 Trace ID，并保留该配置', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master'), gitConfig('gpu', 'gpu-branch')]);
    harness.removeConfig.mockRejectedValueOnce({ error: { message: '删除出错了' }, traceId: 'trace-delete' });
    await renderPage(providers, dropdownStubs);
    await confirmDelete('gpu');
    expect(await screen.findByText('删除出错了（Trace ID: trace-delete）')).toBeInTheDocument();
    expect(screen.getAllByTestId('table-row')).toHaveLength(2);
    expect(harness.listBuildConfigs).toHaveBeenCalledOnce();
  });

  it('当点击默认构建配置的删除时，应不弹出确认框', async () => {
    harness.listBuildConfigs.mockResolvedValue([gitConfig('default', 'master'), gitConfig('gpu', 'gpu-branch')]);
    await renderPage(providers, dropdownStubs);
    const [defaultRow] = await screen.findAllByTestId('table-row');
    await userEvent.click(within(defaultRow).getByText('删除'));
    const title = screen.queryByText('确认删除该构建配置？');
    if (title) expect(title).not.toBeVisible();
    expect(harness.removeConfig).not.toHaveBeenCalled();
  });
});

describe('构建管理：构建入口按镜像来源分发', () => {
  it('当用户查看镜像仓库来源的基本信息时，应只读展示仓库信息并可前往构建管理', async () => {
    const image = { name: 'registry.example.com/team/app', username: 'reader' };
    harness.sourceType = 'imageRegistry';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'imageRegistry',
        imageBuildConfig: image,
      },
    ]);
    harness.getBuildSource.mockResolvedValue({ sourceType: 'imageRegistry' });
    harness.fetchAppDetail.mockResolvedValue({ buildConfig: { sourceType: 'imageRegistry', imageBuildConfig: image } });
    await renderInfoPage();
    expect(await screen.findByText(image.name)).toBeVisible();
    expect(screen.getByText('自定义凭证')).toBeVisible();
    expect(screen.getByText(image.username)).toBeVisible();
    expect(screen.getByText('镜像仓库')).toBeVisible();
    expect(screen.getByRole('button', { name: '复制' })).toBeVisible();
    expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: '前往构建管理' }));
    expect(harness.push).toHaveBeenCalledWith({
      name: 'detail',
      params: { space: 'ws-1', menuName: 'build' },
      query: { activeTab: 'configs' },
    });
    expect(harness.updateBuildConfig).not.toHaveBeenCalled();
  });

  it('当用户从制品页去配置进入时，应落到构建配置 Tab，修正镜像路径后可保存', async () => {
    harness.pendingBuilderSource = 'imageRegistry';
    await renderPage();
    expect(await screen.findByText('构建来源')).toBeVisible();
    expect(screen.getAllByText('构建配置').length).toBeGreaterThan(1);
    expect(screen.queryByRole('button', { name: '执行构建' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument();
    await waitFor(() => expect(harness.consumePendingBuilderSource).toHaveBeenCalledOnce());

    await userEvent.click(screen.getByRole('button', { name: '设置构建来源' }));
    const input = await screen.findByPlaceholderText(/请输入镜像仓库/);
    await userEvent.type(input, 'registry.example.com:5000/team/app!');
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    expect(await screen.findByText(/镜像路径只能包含字母/)).toBeInTheDocument();
    expect(harness.updateBuildConfig).not.toHaveBeenCalled();

    const name = 'registry.example.com:5000/team/App';
    await userEvent.clear(input);
    await userEvent.type(input, name);
    await userEvent.click(screen.getByRole('button', { name: '保存' }));
    await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalledOnce());
    expect(harness.updateBuildConfig.mock.calls[0][0]).toMatchObject({
      sourceType: 'imageRegistry',
      image: { name, useWorkspaceCredential: true },
    });
  });

  it.each(['构建来源', '构建配置'].flatMap(entry => CREDENTIAL_ACTIONS.map(action => ({ action, entry }))))(
    '当用户在$entry中$action镜像凭证时，应按选择保存',
    async ({ action, entry }) => {
      harness.query.activeTab = 'configs';
      harness.listBuildConfigs.mockResolvedValue([
        {
          id: 'cfg-1',
          name: 'default',
          isDefault: true,
          sourceType: 'imageRegistry',
          imageBuildConfig: savedImage(action),
        },
      ]);
      const user = userEvent.setup();
      await renderPage();
      expect(await screen.findByText(action === '回填空间' ? '空间仓库凭证' : '自定义凭证')).toBeVisible();
      await user.click(screen.getAllByRole('button', { name: '编辑' })[entry === '构建来源' ? 0 : 1]);
      await editCredential(user, action);
      await user.click(await screen.findByRole('button', { name: '保存' }));
      await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalledOnce());
      expect(harness.updateBuildConfig.mock.calls[0][0]).toStrictEqual({
        appID: 'app-a',
        codeRepo: null,
        image: expectedImage(action),
        pipeline: null,
        sourceType: 'imageRegistry',
        tagConfig: null,
      });
    },
  );

  it.each(
    ['构建来源', '构建配置'].flatMap(entry => ['pipeline', 'imageRegistry'].map(sourceType => ({ entry, sourceType }))),
  )('当 $sourceType 来源在$entry中连点保存时，应只提交一次', async ({ entry, sourceType }) => {
    harness.sourceType = sourceType;
    harness.query.activeTab = 'configs';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType,
        ...(sourceType === 'pipeline'
          ? { pipelineBuildConfig: { pipelineID: 'p-1', params: {} } }
          : { imageBuildConfig: savedImage('保留') }),
      },
    ]);
    let finish: (value: unknown) => void = () => undefined;
    harness.updateBuildConfig.mockReturnValueOnce(
      new Promise(resolve => {
        finish = resolve;
      }),
    );
    await renderPage();
    await screen.findByText('构建来源');
    await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[entry === '构建来源' ? 0 : 1]);
    const save = await screen.findByRole('button', { name: '保存' });
    await waitFor(() => expect(save).toBeEnabled());
    void fireEvent.click(save);
    void fireEvent.click(save);
    await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalled());
    await fireEvent.click(save);
    await new Promise(resolve => setTimeout(resolve, 100));
    expect(harness.updateBuildConfig).toHaveBeenCalledOnce();
    finish({});
    await waitFor(() => expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument());
  });

  it.each(['构建来源', '构建配置'])(
    '当在%s中更换流水线时，应使用新流水线的默认参数，换回后恢复已存参数',
    async entry => {
      const { BkintegrationsBkciService: bkciService } = await import('~/api/modules/v1');
      // 两条流水线有同名参数，默认值不同
      vi.mocked(bkciService.getBkCIPipelineVariables).mockImplementation(async params => [
        { id: 'BRANCH', defaultValue: params?.pipelineID === 'p-1' ? 'default-1' : 'default-2' },
      ]);
      harness.sourceType = 'pipeline';
      harness.query.activeTab = 'configs';
      harness.listBuildConfigs.mockResolvedValue([
        {
          id: 'cfg-1',
          name: 'default',
          isDefault: true,
          sourceType: 'pipeline',
          pipelineBuildConfig: { pipelineID: 'p-1', params: { BRANCH: 'saved-1' } },
        },
      ]);
      await renderPage([{ name: 'Git', spec: 'bare_git' }]);
      await screen.findByText('构建来源');
      await userEvent.click(screen.getAllByRole('button', { name: '编辑' })[entry === '构建来源' ? 0 : 1]);
      expect(await screen.findByDisplayValue('saved-1')).toBeVisible();

      await userEvent.click(screen.getByRole('button', { name: '选择 p-2' }));
      expect(await screen.findByDisplayValue('default-2')).toBeVisible();
      if (entry === '构建来源') {
        // 切到其他来源再切回，仍是新流水线自己的参数
        await userEvent.click(screen.getByRole('button', { name: '源码仓库' }));
        await userEvent.click(screen.getByRole('button', { name: '流水线' }));
        expect(await screen.findByDisplayValue('default-2')).toBeVisible();
      }
      await userEvent.click(screen.getByRole('button', { name: '选择 p-1' }));
      expect(await screen.findByDisplayValue('saved-1')).toBeVisible();

      await userEvent.click(screen.getByRole('button', { name: '选择 p-2' }));
      expect(await screen.findByDisplayValue('default-2')).toBeVisible();
      await userEvent.click(screen.getByRole('button', { name: '保存' }));
      await waitFor(() => expect(harness.updateBuildConfig).toHaveBeenCalledOnce());
      expect(harness.updateBuildConfig.mock.calls[0][0].pipeline).toEqual({
        pipelineID: 'p-2',
        params: { BRANCH: 'default-2' },
      });
    },
  );

  it('当空间仓库查询失败时，应保留已存镜像并阻止保存，重试成功后再初始化选择器', async () => {
    harness.sourceType = 'codeRepository';
    harness.query.activeTab = 'configs';
    harness.runtime = { mods: { platformBuild: { supported: true } } };
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'codeRepository',
        repoBuildConfig: {
          repoURL: 'https://git.example.com/team/app.git',
          defaultBranch: 'master',
          imageBuildMode: 'platform',
          platformBuildConfig: {
            builderImage: 'registry.example.com/team/builder:v1',
            runnerImage: 'registry.example.com/team/runner:v1',
          },
        },
      },
    ]);
    harness.getWorkspace.mockRejectedValueOnce(new Error('load failed'));
    await renderPage();
    const row = await screen.findByTestId('table-row');
    await userEvent.click(within(row).getByRole('button', { name: '编辑' }));
    expect(await screen.findByText('镜像仓库加载失败')).toBeVisible();
    expect(screen.getByText('registry.example.com/team/runner:v1')).toBeVisible();
    expect(screen.getByRole('button', { name: '保存' })).toBeDisabled();

    harness.getWorkspace.mockResolvedValueOnce({ imageRegistry: { registry: 'registry.example.com/team' } });
    await userEvent.click(screen.getByRole('button', { name: '重试' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '保存' })).toBeEnabled());
    // 选择器挂载时必须仍在加载，否则会在拿到空间仓库前误判自定义镜像
    expect(harness.selectorMounts).toHaveLength(4);
    expect(harness.selectorMounts.every(Boolean)).toBe(true);
  });

  it('当代码仓库配置尚未加载完成时，应展示多份配置骨架屏', async () => {
    harness.sourceType = 'codeRepository';
    harness.query.activeTab = 'configs';
    harness.listBuildConfigs.mockReturnValue(new Promise(() => undefined));
    harness.getBuildSource.mockReturnValue(new Promise(() => undefined));
    await renderPage();
    expect(await screen.findByTestId('build-config-skeleton-table')).toBeVisible();
    expect(screen.queryByTestId('build-config-skeleton-detail')).not.toBeInTheDocument();
    expect(screen.queryByText('构建来源')).not.toBeInTheDocument();
  });

  it.each(['imageRegistry', 'pipeline'])('当 %s 配置尚未加载完成时，应展示单份配置骨架屏', async sourceType => {
    harness.sourceType = sourceType;
    harness.query.activeTab = 'configs';
    harness.listBuildConfigs.mockReturnValue(new Promise(() => undefined));
    harness.getBuildSource.mockReturnValue(new Promise(() => undefined));
    await renderPage();
    expect(await screen.findByTestId('build-config-skeleton-detail')).toBeVisible();
    expect(screen.queryByTestId('build-config-skeleton-table')).not.toBeInTheDocument();
    expect(screen.queryByText('构建来源')).not.toBeInTheDocument();
  });

  it.each(['helm', 'agones'])('当 %s 应用进入构建管理时，应保持原有交互', async appType => {
    harness.appType = appType;
    harness.sourceType = 'codeRepository';
    await renderPage();
    expect(await screen.findByText('构建管理')).toBeVisible();
    expect(screen.queryByText('构建记录')).not.toBeInTheDocument();
    expect(screen.queryByText('构建来源')).not.toBeInTheDocument();
    expect(screen.getByText('构建配置')).toBeVisible();
  });

  it('当代码仓库来源的应用查看构建配置时，应可以新建多份配置', async () => {
    harness.sourceType = 'codeRepository';
    harness.pendingBuilderSource = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'codeRepository',
        codeRepo: { repoURL: 'https://git.example.com/team/app.git', defaultBranch: 'master' },
      },
    ]);
    harness.getBuildSource.mockResolvedValue({
      sourceType: 'codeRepository',
      codeRepo: { repoURL: 'https://git.example.com/team/app.git' },
    });
    await renderPage();
    expect(await screen.findByText('构建来源')).toBeVisible();
    expect(await screen.findByRole('button', { name: '新建配置' })).toBeVisible();
  });

  it('当从基本信息查看流水线参数进入时，应直接打开配置侧滑并清除 URL 参数', async () => {
    harness.sourceType = 'pipeline';
    Object.assign(harness.query, { activeTab: 'configs', configAction: 'edit' });
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'pipeline',
        pipelineBuildConfig: { pipelineID: 'p-1', params: {} },
      },
    ]);
    harness.getBuildSource.mockResolvedValue({ sourceType: 'pipeline', pipeline: { pipelineID: 'p-1' } });
    await renderPage();
    expect(await screen.findByRole('button', { name: '保存' })).toBeVisible();
    expect(harness.query).toEqual({ activeTab: 'configs' });
  });

  it('当镜像仓库来源的应用查看构建配置时，应展示仓库信息且不支持新建配置', async () => {
    harness.sourceType = 'imageRegistry';
    harness.pendingBuilderSource = 'imageRegistry';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'imageRegistry',
        imageBuildConfig: { name: 'mirrors.example.com/team/app', username: 'reader' },
      },
    ]);
    harness.getBuildSource.mockResolvedValue({ sourceType: 'imageRegistry' });
    await renderPage();
    expect(await screen.findByText('构建来源')).toBeVisible();
    expect((await screen.findAllByText('mirrors.example.com/team/app')).length).toBeGreaterThan(0);
    expect(screen.getByText('reader')).toBeVisible();
    expect(screen.queryByRole('button', { name: '新建配置' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: '保存' })).not.toBeInTheDocument();

    const editButtons = screen.getAllByRole('button', { name: '编辑' });
    expect(editButtons).toHaveLength(2);
    await userEvent.click(editButtons[1]);
    expect(await screen.findByRole('button', { name: '保存' })).toBeVisible();
    expect(await screen.findByDisplayValue('mirrors.example.com/team/app')).toBeVisible();
    expect(screen.getByDisplayValue('reader')).toBeVisible();
    expect(screen.queryByRole('button', { name: '源码仓库' })).not.toBeInTheDocument();
  });

  it('当流水线来源的应用查看构建配置时，不应出现新建配置', async () => {
    harness.sourceType = 'pipeline';
    harness.pendingBuilderSource = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'pipeline',
        pipeline: { pipelineID: 'p-1', params: {} },
      },
    ]);
    harness.getBuildSource.mockResolvedValue({ sourceType: 'pipeline', pipeline: { pipelineID: 'p-1' } });
    await renderPage();
    expect(await screen.findByText('构建来源')).toBeVisible();
    expect((await screen.findAllByText('p-1')).length).toBeGreaterThan(0);
    expect(screen.queryByRole('button', { name: '新建配置' })).not.toBeInTheDocument();
  });

  it('当用户查看镜像仓库来源的应用时，应禁用执行构建', async () => {
    await renderPage();
    await waitFor(() => expect(screen.getByRole('button', { name: '执行构建' })).toBeInTheDocument());
    expect(screen.getByRole('button', { name: '执行构建' })).toBeDisabled();
  });

  it('当用户对代码仓库来源的应用点击执行构建时，应弹出执行配置', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue([
      {
        id: 'cfg-1',
        name: 'default',
        isDefault: true,
        sourceType: 'codeRepository',
        repoBuildConfig: { defaultBranch: 'master' },
      },
    ]);
    await renderPage();
    const button = await screen.findByRole('button', { name: '执行构建' });
    expect(button).toBeEnabled();
    await userEvent.click(button);
    // Popover 内容在点击后异步渲染，全量并行下可能超过 waitFor 默认 1s
    await waitFor(() => expect(screen.getByText('执行配置')).toBeInTheDocument(), { timeout: 5000 });
  });

  it.each(['codeRepository', 'pipeline', 'imageRegistry'])(
    '当 %s 还没有构建配置时，应提示前往新建',
    async sourceType => {
      harness.sourceType = sourceType;
      await renderPage();
      expect(await screen.findByText('还没有构建配置，新建后即可执行构建')).toBeVisible();
      if (sourceType !== 'imageRegistry') {
        expect(screen.getByRole('button', { name: '执行构建' })).toBeDisabled();
      }
      await userEvent.click(screen.getByRole('button', { name: '前往新建' }));
      expect(harness.replace).toHaveBeenCalledWith(expect.objectContaining({ query: { activeTab: 'configs' } }));
    },
  );

  it.each(['codeRepository', 'pipeline', 'imageRegistry'])(
    '当 %s 已有构建配置时，不应提示前往新建',
    async sourceType => {
      harness.sourceType = sourceType;
      harness.listBuildConfigs.mockResolvedValue([
        {
          id: 'cfg-1',
          name: 'default',
          isDefault: true,
          sourceType,
          ...(sourceType === 'codeRepository'
            ? { repoBuildConfig: { defaultBranch: 'master' } }
            : sourceType === 'pipeline'
              ? { pipeline: { pipelineID: 'p-1', params: {} } }
              : { image: { name: 'mirrors.example.com/team/app' } }),
        },
      ]);
      await renderPage();
      expect(await screen.findByRole('button', { name: '执行构建' })).toBeVisible();
      expect(screen.queryByText('还没有构建配置，新建后即可执行构建')).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: '前往新建' })).not.toBeInTheDocument();
      if (sourceType !== 'imageRegistry') {
        expect(screen.getByRole('button', { name: '执行构建' })).toBeEnabled();
      }
    },
  );

  it('当构建配置列表加载失败时，不应提示还没有构建配置', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockRejectedValue(new Error('failed'));
    await renderPage();
    expect(await screen.findByRole('button', { name: '执行构建' })).toBeEnabled();
    expect(screen.queryByText('还没有构建配置，新建后即可执行构建')).not.toBeInTheDocument();
  });
});

describe('构建管理：提交执行构建', () => {
  const config = (id: string, defaultBranch: string) => ({
    id,
    name: id,
    isDefault: id === 'default',
    sourceType: 'codeRepository',
    repoBuildConfig: { type: 'Git', repoURL: 'https://git.example.com/team/app.git', defaultBranch },
  });
  const stubs = {
    BuildConfigSelect: {
      props: ['configs', 'modelValue'],
      emits: ['update:modelValue'],
      template: `<div data-testid="build-config-select" :data-value="modelValue">
        <button v-for="item in configs" :key="item.id" type="button" @click="$emit('update:modelValue', item.id)">选择 {{ item.name }}</button>
      </div>`,
    },
    ViewBuildLog: true,
  };

  async function openExecuteForm() {
    const { ApiServerService: apiService } = await import('~/api/modules/bkmsserver');
    vi.mocked(apiService.GetRecommendedImageTag).mockResolvedValue('recommended');
    await renderPage([], stubs);
    await userEvent.click(await screen.findByRole('button', { name: '执行构建' }));
    await screen.findByText('执行配置', {}, { timeout: 5000 });
    const tag = await screen.findByPlaceholderText(/v1\.0\.0-alpha\.1/);
    // 推荐版本号回填后再提交，确保表单已复位完成
    await waitFor(() => expect(tag).not.toHaveValue(''));
    return tag as HTMLInputElement;
  }

  async function submit(tag: HTMLInputElement, value: string) {
    await fireEvent.update(tag, value);
    // jsdom 下按真实指针事件点击会让执行配置弹层收起，改用 fireEvent
    await fireEvent.click(screen.getByRole('button', { name: '确认' }));
    await waitFor(() => expect(harness.createBuild).toHaveBeenCalledOnce());
    return harness.createBuild.mock.calls[0];
  }

  beforeEach(() => {
    harness.sourceType = 'codeRepository';
  });

  it('当只有一份构建配置时，应提交版本号并交给后端使用默认配置', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'master')]);
    const tag = await openExecuteForm();
    expect(screen.queryByTestId('build-config-select')).not.toBeInTheDocument();
    expect(await submit(tag, 'v1.0.0')).toEqual([
      { appID: 'app-a', imageTag: 'v1.0.0', revisionType: 'branch', revision: 'master', branch: 'master' },
      { interceptorErr: false },
    ]);
    expect(await screen.findByText('操作成功')).toBeInTheDocument();
  });

  it('当已有进行中的构建时，仍可选择其他构建配置并按其默认分支提交', async () => {
    harness.listBuildConfigs.mockResolvedValue([config('default', 'master'), config('gpu', 'gpu-branch')]);
    harness.listBuildRecords.mockResolvedValue({
      count: 1,
      results: [{ buildID: 'b-0', buildConfigID: 'gpu', buildConfigName: 'gpu', status: 'running' }],
    });
    const tag = await openExecuteForm();
    await waitFor(() => expect(screen.getByTestId('build-config-select')).toHaveAttribute('data-value', 'default'));
    await fireEvent.click(screen.getByRole('button', { name: '选择 gpu' }));
    await waitFor(() => expect(screen.getByTestId('build-config-select')).toHaveAttribute('data-value', 'gpu'));
    await waitFor(() => expect(tag).not.toHaveValue(''));
    const [body] = await submit(tag, 'v2.0.0');
    expect(body).toEqual({
      appID: 'app-a',
      buildConfigID: 'gpu',
      imageTag: 'v2.0.0',
      revisionType: 'branch',
      revision: 'gpu-branch',
      branch: 'gpu-branch',
    });
    expect(harness.listBuildRecords.mock.calls.some(([params]) => params.buildConfigID)).toBe(false);
  });
});

describe('构建管理：构建记录搜索', () => {
  const configs = (count: number) =>
    ['default', 'gpu'].slice(0, count).map(id => ({ id, name: id, isDefault: id === 'default' }));
  const stubs = {
    FlexRow: { template: '<div><slot name="left" /><slot name="right" /></div>' },
  };

  it('当存在多份构建配置时，搜索提示应包含构建配置', async () => {
    harness.sourceType = 'codeRepository';
    harness.listBuildConfigs.mockResolvedValue(configs(2));
    await renderPage([], stubs);
    const input = await screen.findByPlaceholderText('搜索构建配置、制品、触发人');
    await fireEvent.update(input, 'gpu');
    await waitFor(() =>
      expect(harness.listBuildRecords).toHaveBeenLastCalledWith(
        expect.objectContaining({ keyword: 'gpu' }),
        expect.anything(),
      ),
    );
  });

  it.each([
    { appType: 'trpc', sourceType: 'codeRepository', count: 1 },
    { appType: 'trpc', sourceType: 'pipeline', count: 2 },
    { appType: 'trpc', sourceType: 'imageRegistry', count: 2 },
    { appType: 'helm', sourceType: 'codeRepository', count: 2 },
    { appType: 'agones', sourceType: 'codeRepository', count: 2 },
  ])('当 $appType 应用为 $sourceType 且有 $count 份配置时，搜索提示不应包含构建配置', async scenario => {
    harness.appType = scenario.appType;
    harness.sourceType = scenario.sourceType;
    harness.listBuildConfigs.mockResolvedValue(configs(scenario.count));
    await renderPage([], stubs);
    if (scenario.appType === 'trpc' && scenario.sourceType === 'codeRepository') {
      await waitFor(() => expect(harness.listBuildConfigs).toHaveBeenCalled());
    }
    expect(await screen.findByPlaceholderText('搜索制品、触发人')).toBeInTheDocument();
    expect(screen.queryByPlaceholderText('搜索构建配置、制品、触发人')).not.toBeInTheDocument();
  });
});

describe('构建配置接口层', () => {
  const detail = {
    id: 'cfg-1',
    name: 'default',
    isDefault: true,
    sourceType: 'codeRepository',
    codeRepo: { repoURL: 'https://git.example.com/team/app.git', defaultBranch: 'master' },
    pipeline: { pipelineID: 'p-1', params: {} },
    image: { name: 'registry.example.com/team/app' },
    creator: 'alice',
    updater: 'bob',
    createdAt: '2026-01-01',
    updatedAt: '2026-01-02',
  };
  const profile = {
    createdAt: '2026-01-01',
    creator: 'alice',
    id: 'cfg-1',
    imageBuildConfig: detail.image,
    isDefault: true,
    name: 'default',
    pipelineBuildConfig: detail.pipeline,
    repoBuildConfig: detail.codeRepo,
    sourceType: 'codeRepository',
    tagConfig: undefined,
    updatedAt: '2026-01-02',
    updatedBy: 'bob',
  };
  const options = { interceptorErr: false, needStatus: true };

  async function setup(method: 'delete' | 'get' | 'post' | 'put', result: unknown) {
    const { BuildConfigsService: service } =
      await vi.importActual<typeof BuildConfigsModule>('~/api/modules/build-configs');
    const { v1Fetch } = await import('~/api/clients');
    const request = vi.fn().mockResolvedValue(result);
    const endpoint = vi.spyOn(v1Fetch, method).mockReturnValue(request);
    return { endpoint, request, service };
  }

  it('当查询构建配置列表时，应请求列表接口并转换成页面字段', async () => {
    const { endpoint, request, service } = await setup('get', [detail]);
    expect(await service.list({ appID: 'app-a' }, options)).toEqual([profile]);
    expect(endpoint).toHaveBeenCalledWith('/apps/{appID}/build-configs');
    expect(request).toHaveBeenCalledWith({ appID: 'app-a' }, options);

    request.mockResolvedValueOnce(null);
    expect(await service.list({ appID: 'app-a' })).toEqual([]);
  });

  it('当删除构建配置时，应请求单份配置接口', async () => {
    const { endpoint, request, service } = await setup('delete', undefined);
    await service.remove({ appID: 'app-a', configID: 'cfg-1' }, options);
    expect(endpoint).toHaveBeenCalledWith('/apps/{appID}/build-configs/{configID}');
    expect(request).toHaveBeenCalledWith({ appID: 'app-a', configID: 'cfg-1' }, options);
  });

  it('当设置默认构建配置时，应请求设为默认接口并返回页面字段', async () => {
    const { endpoint, request, service } = await setup('post', detail);
    expect(await service.setDefault({ appID: 'app-a', configID: 'cfg-1' }, options)).toEqual(profile);
    expect(endpoint).toHaveBeenCalledWith('/apps/{appID}/build-configs/{configID}/set-default');
    expect(request).toHaveBeenCalledWith({ appID: 'app-a', configID: 'cfg-1' }, options);
  });

  it('当查询和修改构建来源时，应请求构建来源接口', async () => {
    const read = await setup('get', { sourceType: 'codeRepository' });
    expect(await read.service.getSource({ appID: 'app-a' }, options)).toEqual({ sourceType: 'codeRepository' });
    expect(read.endpoint).toHaveBeenCalledWith('/apps/{appID}/build-source');

    const write = await setup('put', {});
    const body = { appID: 'app-a', codeRepo: { repoURL: 'https://git.example.com/team/app.git', type: 'Git' } };
    await write.service.updateSource(body, options);
    expect(write.endpoint).toHaveBeenCalledWith('/apps/{appID}/build-source');
    expect(write.request).toHaveBeenCalledWith(body, options);
  });
});
