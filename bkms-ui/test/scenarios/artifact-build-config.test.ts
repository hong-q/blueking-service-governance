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

import { fireEvent, render, screen, waitFor, within } from '@testing-library/vue';
import { createPinia } from 'pinia';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { i18nGlobalMocks } from '../helpers/mock-i18n';

const harness = vi.hoisted(() => ({
  appType: 'trpc',
  listAppImages: vi.fn(),
  listBuildConfigs: vi.fn(),
}));

vi.mock('vue-i18n', async () => (await import('../helpers/mock-i18n')).i18nMockFactory());
vi.mock('@blueking/table', async () => {
  const { defineComponent, h } = await import('vue');
  const table = await import('../helpers/mock-table');
  type Column = { children?: Record<string, (scope: unknown) => unknown[]>; props?: { field?: string } };
  // 同时渲染列内容与展开行内容
  const tableStub = defineComponent({
    name: 'ArtifactTableStub',
    props: { data: { type: Array, default: () => [] } },
    setup(props, { slots }) {
      return () => {
        const columns = ((slots.default?.() ?? []) as Column[]).filter(
          col => typeof col.children === 'object' && col.children,
        );
        return h(
          'div',
          props.data.map(row =>
            h('div', [
              ...columns
                .filter(col => col.props?.field)
                .map(col => h('div', { 'data-testid': col.props?.field }, col.children?.default?.({ row }) as never)),
              h('div', { 'data-testid': 'expand' }, columns[0]?.children?.content?.({ row }) as never),
            ]),
          ),
        );
      };
    },
  });
  return { Table: tableStub, TableColumn: table.TableColumnStub };
});
vi.mock('~/api/modules/v1', () => ({
  EnvService: { listAppEnvs: vi.fn(() => Promise.resolve([])) },
  ImagesService: {
    listAppImages: harness.listAppImages,
    listImageTagDeployRecords: vi.fn(() => Promise.resolve({ results: [] })),
  },
}));
vi.mock('~/api/modules/v1/env', () => ({ EnvService: { listAppEnvs: vi.fn(() => Promise.resolve([])) } }));
vi.mock('~/api/modules/build-configs', () => ({ BuildConfigsService: { list: harness.listBuildConfigs } }));
vi.mock('~/stores/app-detail', () => ({
  useAppDetail: () => ({
    appID: 'app-a',
    appType: harness.appType,
    appDetail: { buildConfig: { sourceType: 'codeRepository' }, workspaceID: 'ws-1' },
  }),
}));
vi.mock('~/stores/user-name', () => ({
  useUserNameStore: () => ({ resolveUserNames: vi.fn(), getDisplayName: (id: string) => id }),
}));

const config = (id: string) => ({ id, name: id });

async function renderPage(active: string[], linked: string[], rows: { buildConfigName?: string; tag: string }[]) {
  harness.listBuildConfigs.mockResolvedValue(active.map(config));
  harness.listAppImages.mockResolvedValue({
    count: rows.length,
    results: rows.map(row => ({ repository: 'repo/app', buildConfigID: row.buildConfigName || '', ...row })),
    buildConfigs: linked.map(config),
  });
  const { default: containerImage } = await import('~/pages/application/detail/artifact/container-image.vue');
  const options = {
    global: {
      plugins: [createPinia()],
      mocks: i18nGlobalMocks,
      stubs: {
        FlexRow: { template: '<div><slot name="left" /><slot name="right" /></div>' },
        Skeleton: { props: ['loading'], template: '<div><slot v-if="!loading" /></div>' },
        SearchSelect: {
          props: { data: Array, modelValue: Array },
          emits: ['update:modelValue'],
          template: `<div data-testid="search">
            <section v-for="item in data" :key="item.id" :data-testid="'search-' + item.id">
              <button v-for="child in item.children || []" :key="child.id" type="button"
                @click="$emit('update:modelValue', [{ id: item.id, name: item.name, values: [child] }])">{{ child.name }}</button>
            </section>
          </div>`,
        },
        DeleteImageTagDialog: true,
        PermErrorDialog: true,
      },
    },
  };
  render(containerImage as never, options as never);
  await screen.findByTestId('expand');
}

beforeEach(() => {
  vi.clearAllMocks();
  harness.appType = 'trpc';
});

describe('制品管理：容器镜像的构建配置', () => {
  it('当应用存在多份构建配置时，列表和展开详情应展示构建配置，未关联时显示 --', async () => {
    await renderPage(['default', 'gpu'], ['default'], [{ tag: 'manual' }]);
    expect(await screen.findByTestId('buildConfigName')).toHaveTextContent('--');
    const expand = screen.getByTestId('expand');
    expect(await within(expand).findByText('构建配置：')).toBeInTheDocument();
    const filter = screen.getByTestId('search-buildConfigID');
    expect(
      within(filter)
        .getAllByRole('button')
        .map(button => button.textContent),
    ).toEqual(['default', 'gpu']);
  });

  it('当镜像来自多种构建配置时，应按所选构建配置筛选', async () => {
    // 未关联配置的空项不进入筛选项
    await renderPage(['default'], ['default', 'old', ''], [{ tag: 'v1', buildConfigName: 'old' }]);
    expect(await screen.findByTestId('buildConfigName')).toHaveTextContent('old');
    const expand = screen.getByTestId('expand');
    expect(await within(expand).findByText('old')).toBeInTheDocument();
    const filter = screen.getByTestId('search-buildConfigID');
    expect(
      within(filter)
        .getAllByRole('button')
        .map(button => button.textContent),
    ).toEqual(['default', 'old']);
    await fireEvent.click(within(filter).getByRole('button', { name: 'old' }));
    await waitFor(() =>
      expect(harness.listAppImages).toHaveBeenLastCalledWith(
        expect.objectContaining({ buildConfigID: 'old', keyword: '' }),
      ),
    );
  });

  it.each([
    { appType: 'trpc', active: ['default'], linked: ['default'] },
    { appType: 'helm', active: ['default', 'gpu'], linked: ['default', 'gpu'] },
    { appType: 'agones', active: ['default', 'gpu'], linked: ['default', 'gpu'] },
  ])('当 $appType 应用不满足展示条件时，应保持原有列表', async ({ appType, active, linked }) => {
    harness.appType = appType;
    await renderPage(active, linked, [{ tag: 'v1', buildConfigName: 'default' }]);
    const expand = screen.getByTestId('expand');
    expect(await within(expand).findByText('源材料：')).toBeInTheDocument();
    expect(within(expand).queryByText('构建配置：')).not.toBeInTheDocument();
    expect(screen.queryByTestId('buildConfigName')).not.toBeInTheDocument();
    expect(screen.queryByTestId('search-buildConfigID')).not.toBeInTheDocument();
    expect(screen.getByTestId('search-tag')).toBeInTheDocument();
  });
});
