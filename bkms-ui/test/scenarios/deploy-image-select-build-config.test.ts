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

import { ref } from 'vue';

import userEvent from '@testing-library/user-event';
import { render, screen, waitFor, within } from '@testing-library/vue';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppBuildConfigs } from '~/composables/use-app-build-configs';
import ImageSelect from '~/pages/application/components/image-select.vue';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const harness = vi.hoisted(() => ({
  appType: 'trpc',
  listTags: vi.fn(),
  listBuildConfigs: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('vue-router', async () => (await import('../helpers/mock-router')).createRouterMock());
vi.mock('~/api/modules/bkmsserver', () => ({ ApiServerService: { ListDeployableImageTags: harness.listTags } }));
vi.mock('~/api/modules/build-configs', () => ({ BuildConfigsService: { list: harness.listBuildConfigs } }));
vi.mock('~/stores/app-detail', () => ({
  useAppDetail: () => ({
    appID: 'app-a',
    appType: harness.appType,
    appDetail: { buildConfig: { sourceType: 'codeRepository' } },
  }),
}));

const tags = [
  { tag: 'v1', buildConfigID: 'default', buildConfigName: 'default' },
  { tag: 'v2', buildConfigID: 'gpu', buildConfigName: 'gpu' },
  { tag: 'v3', buildConfigID: '', buildConfigName: '' },
];

function filters() {
  return [...document.querySelectorAll('.image-select-filter')].map(item => item.textContent?.trim());
}

/** 模拟宿主：双向绑定镜像 Tag，并可触发重置、刷新配置和切换环境。 */
async function openHost(configs: string[]) {
  harness.listBuildConfigs.mockResolvedValue(configs.map(id => ({ id, name: id })));
  const view = render(
    {
      components: { ImageSelect },
      setup() {
        const { fetchBuildConfigs } = useAppBuildConfigs();
        return { fetchBuildConfigs, select: ref(), tag: ref(''), envName: ref('test') };
      },
      template: `<div>
        <ImageSelect ref="select" v-model:value="tag" :env-name="envName" />
        <button type="button" @click="select.reset()">重置</button>
        <button type="button" @click="fetchBuildConfigs()">刷新配置</button>
        <button type="button" @click="envName = 'prod'">切换环境</button>
      </div>`,
    },
    { global: { plugins: [createPinia()], mocks: i18nGlobalMocks } },
  );
  const wrapper = view.container.querySelector<HTMLElement>('.image-select-wrapper')!;
  await waitFor(() => expect(harness.listTags).toHaveBeenCalled());
  await userEvent.click(wrapper.querySelector('.bk-select-trigger')!);
  await waitFor(() => expect(filters()).toHaveLength(configs.length + 1));
  await waitFor(() => expect(document.querySelector('.bk-select-option')).toBeInTheDocument());
  expect(harness.listBuildConfigs).toHaveBeenCalledOnce();
  return wrapper;
}

async function openSelect(configs: string[]) {
  harness.listBuildConfigs.mockResolvedValue(configs.map(id => ({ id, name: id })));
  const view = render(ImageSelect, {
    props: { envName: 'test', value: '' },
    global: { plugins: [createPinia()], mocks: i18nGlobalMocks },
  });
  await waitFor(() => expect(harness.listTags).toHaveBeenCalled());
  await userEvent.click(view.container.querySelector('.bk-select-trigger')!);
  await waitFor(() => expect(document.querySelector('.bk-select-option')).toBeInTheDocument());
}

function option(tag: string) {
  return [...document.querySelectorAll<HTMLElement>('.bk-select-option')].find(item =>
    item.textContent?.includes(tag),
  )!;
}

Element.prototype.scrollIntoView = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  harness.appType = 'trpc';
  harness.listTags.mockImplementation(async ({ buildConfigID }: { buildConfigID?: string }) => {
    const results = buildConfigID ? tags.filter(item => item.buildConfigID === buildConfigID) : tags;
    return { count: String(results.length), results };
  });
});

describe('部署：镜像 Tag 下拉的构建配置筛选', () => {
  it('当存在多份构建配置时，应标出每个 Tag 的配置并支持按配置筛选', async () => {
    await openSelect(['default', 'gpu']);
    expect(filters()).toEqual(['全部', 'default', 'gpu']);
    expect(within(option('v2')).getByText('gpu')).toBeInTheDocument();
    expect(within(option('v3')).getByText('未关联配置')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() =>
      expect(harness.listTags).toHaveBeenLastCalledWith(expect.objectContaining({ buildConfigID: 'gpu', page: 1 })),
    );
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: '全部' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(3));
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });

  it('当同时存在多个镜像选择器时，筛选结果不应影响其他选择器', async () => {
    harness.listBuildConfigs.mockResolvedValue(['default', 'gpu'].map(id => ({ id, name: id })));
    const view = render(
      {
        components: { ImageSelect },
        template: '<div><ImageSelect env-name="test" value="" /><ImageSelect env-name="test" value="" /></div>',
      },
      { global: { plugins: [createPinia()], mocks: i18nGlobalMocks } },
    );
    await waitFor(() => expect(harness.listTags).toHaveBeenCalledTimes(2));
    await userEvent.click(view.container.querySelector('.bk-select-trigger')!);
    await waitFor(() => expect(document.querySelectorAll('.bk-select-options')).toHaveLength(2));
    const [first, second] = document.querySelectorAll<HTMLElement>('.bk-select-options');

    await userEvent.click(await within(first).findByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(first.querySelectorAll('.bk-select-option')).toHaveLength(1));
    expect(second.querySelectorAll('.bk-select-option')).toHaveLength(3);
  });

  it('当选中镜像后切换筛选时，输入框应继续显示已选镜像的构建配置', async () => {
    const wrapper = await openHost(['default', 'gpu']);
    await userEvent.click(option('v2'));
    await waitFor(() => expect(wrapper).toHaveClass('has-config-badge'));
    expect(wrapper.lastElementChild).toHaveTextContent('v2gpu');

    await userEvent.click(wrapper.querySelector('.bk-select-trigger')!);
    await userEvent.click(await screen.findByRole('button', { name: 'default' }));
    await waitFor(() =>
      expect(harness.listTags).toHaveBeenLastCalledWith(expect.objectContaining({ buildConfigID: 'default' })),
    );
    expect(wrapper.lastElementChild).toHaveTextContent('v2gpu');
  });

  it('当筛选结果为空时，应提示暂无镜像并可通过查看全部恢复', async () => {
    await openHost(['default', 'gpu', 'empty']);
    await userEvent.click(screen.getByRole('button', { name: 'empty' }));
    expect(await screen.findByText('当前筛选条件下暂无可用镜像')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: '查看全部' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(3));
    expect(screen.getByRole('button', { name: '全部' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('当重置选择器时，应刷新构建配置并清空筛选', async () => {
    await openHost(['default', 'gpu']);
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    harness.listBuildConfigs.mockResolvedValue(['default', 'gpu', 'cpu'].map(id => ({ id, name: id })));
    await userEvent.click(screen.getByRole('button', { name: '重置' }));
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'gpu', 'cpu']));
    expect(harness.listBuildConfigs).toHaveBeenCalledTimes(2);
    expect(document.querySelector('.image-select-filter.is-active')).toHaveTextContent('全部');
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });

  it('当筛选中的构建配置被删除时，应取消该筛选', async () => {
    await openHost(['default', 'gpu', 'cpu']);
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    harness.listBuildConfigs.mockResolvedValue(['default', 'cpu'].map(id => ({ id, name: id })));
    await userEvent.click(screen.getByRole('button', { name: '刷新配置' }));
    await waitFor(() => expect(filters()).toEqual(['全部', 'default', 'cpu']));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(3));
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });

  it('当切换环境时，应清空构建配置筛选', async () => {
    await openHost(['default', 'gpu']);
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await waitFor(() => expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1));

    await userEvent.click(screen.getByRole('button', { name: '切换环境' }));
    await waitFor(() => expect(harness.listTags.mock.lastCall?.[0]).toMatchObject({ envName: 'prod', page: 1 }));
    expect(harness.listTags.mock.lastCall?.[0]).not.toHaveProperty('buildConfigID');
  });

  it('当旧筛选的请求晚于新筛选返回时，不应覆盖当前列表', async () => {
    await openHost(['default', 'gpu']);
    let releaseStale!: (value: unknown) => void;
    harness.listTags.mockReturnValueOnce(
      new Promise(resolve => {
        releaseStale = resolve;
      }),
    );
    await userEvent.click(screen.getByRole('button', { name: 'gpu' }));
    await userEvent.click(screen.getByRole('button', { name: 'default' }));
    await waitFor(() => expect(option('v1')).toBeDefined());

    releaseStale({ count: '1', results: [tags[1]] });
    await new Promise(resolve => setTimeout(resolve, 0));
    expect(document.querySelectorAll('.bk-select-option')).toHaveLength(1);
    expect(option('v2')).toBeUndefined();
  });

  it.each([
    { appType: 'trpc', configs: ['default'] },
    { appType: 'helm', configs: ['default', 'gpu'] },
  ])('当 $appType 应用不支持多份配置时，下拉应保持原样', async ({ appType, configs }) => {
    harness.appType = appType;
    await openSelect(configs);
    expect(filters()).toEqual([]);
    expect(option('v1').textContent?.trim()).toBe('v1');
    expect(screen.getByText('去构建')).toBeInTheDocument();
  });
});
