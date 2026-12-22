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

import { effectScope } from 'vue';

import { flushPromises } from '@vue/test-utils';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppBuildConfigs } from '~/composables/use-app-build-configs';
import { useAppDetail } from '~/stores/app-detail';

const listBuildConfigs = vi.hoisted(() => vi.fn());

vi.mock('~/api/modules/build-configs', () => ({ BuildConfigsService: { list: listBuildConfigs } }));
vi.mock('~/stores/app-detail', async () => {
  const { reactive } = await import('vue');
  const store = reactive({ appID: 'app-a', appType: 'trpc', appDetail: { buildConfig: { sourceType: '' } } });
  return { useAppDetail: () => store };
});

const store = useAppDetail() as unknown as {
  appDetail: { buildConfig: { sourceType: string } };
  appID: string;
  appType: string;
};
const scopes: ReturnType<typeof effectScope>[] = [];

function configs(...ids: string[]) {
  return ids.map((id, index) => ({ id, name: id, isDefault: index === 0 }));
}

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>(done => {
    resolve = done;
  });
  return { promise, resolve };
}

function mount() {
  const scope = effectScope();
  scopes.push(scope);
  return { ...scope.run(useAppBuildConfigs)!, stop: () => scope.stop() };
}

beforeEach(() => {
  store.appID = 'app-a';
  store.appType = 'trpc';
  store.appDetail.buildConfig.sourceType = 'codeRepository';
  listBuildConfigs.mockReset().mockResolvedValue(configs('default', 'gpu'));
});

afterEach(() => {
  for (const scope of scopes.splice(0)) scope.stop();
});

describe('useAppBuildConfigs', () => {
  it('当多个组件同时或先后使用时，应只请求一次并共用列表', async () => {
    const first = mount();
    const second = mount();
    await flushPromises();
    const later = mount();

    expect(listBuildConfigs).toHaveBeenCalledOnce();
    expect(listBuildConfigs).toHaveBeenCalledWith({ appID: 'app-a' });
    for (const consumer of [first, second, later]) {
      expect(consumer.buildConfigs.value.map(item => item.id)).toEqual(['default', 'gpu']);
      expect(consumer.supportsMultiBuildConfig.value).toBe(true);
      expect(consumer.defaultBuildConfig.value?.id).toBe('default');
      expect(consumer.findBuildConfig('gpu')?.id).toBe('gpu');
    }
  });

  it('当同时刷新时，应合并为一次请求并同步给所有组件', async () => {
    const first = mount();
    const second = mount();
    await flushPromises();

    listBuildConfigs.mockResolvedValue(configs('default', 'gpu', 'cpu'));
    await Promise.all([first.fetchBuildConfigs(), second.fetchBuildConfigs()]);
    expect(listBuildConfigs).toHaveBeenCalledTimes(2);
    expect(second.buildConfigs.value).toHaveLength(3);

    await first.fetchBuildConfigs();
    expect(listBuildConfigs).toHaveBeenCalledTimes(3);
  });

  it('当部分组件卸载时应保留列表，全部卸载后应释放并在下次重新请求', async () => {
    const first = mount();
    const second = mount();
    await flushPromises();

    first.stop();
    expect(second.buildConfigs.value).toHaveLength(2);
    second.stop();

    const next = mount();
    expect(next.buildConfigs.value).toEqual([]);
    await flushPromises();
    expect(listBuildConfigs).toHaveBeenCalledTimes(2);
    expect(next.buildConfigs.value).toHaveLength(2);
  });

  it('当请求失败时应回落为空列表，刷新后可以恢复', async () => {
    listBuildConfigs.mockRejectedValueOnce(new Error('failed'));
    const consumer = mount();
    await flushPromises();
    expect(consumer.buildConfigs.value).toEqual([]);
    expect(consumer.buildConfigsLoadFailed.value).toBe(true);
    expect(consumer.buildConfigsLoaded.value).toBe(true);
    expect(consumer.supportsMultiBuildConfig.value).toBe(false);

    await consumer.fetchBuildConfigs();
    expect(consumer.buildConfigs.value).toHaveLength(2);
  });

  it('当切换应用时，应清空旧列表并丢弃旧应用的请求结果', async () => {
    const first = mount();
    mount();
    await flushPromises();

    const pendingA = deferred<ReturnType<typeof configs>>();
    const pendingB = deferred<ReturnType<typeof configs>>();
    listBuildConfigs.mockImplementation(({ appID }: { appID: string }) =>
      appID === 'app-a' ? pendingA.promise : pendingB.promise,
    );
    void first.fetchBuildConfigs();
    store.appID = 'app-b';
    await flushPromises();
    expect(first.buildConfigs.value).toEqual([]);
    expect(listBuildConfigs.mock.calls.filter(([params]) => params.appID === 'app-b')).toHaveLength(1);

    pendingA.resolve(configs('stale-1', 'stale-2'));
    await flushPromises();
    expect(first.buildConfigs.value).toEqual([]);

    pendingB.resolve(configs('b-1', 'b-2'));
    await flushPromises();
    expect(first.buildConfigs.value.map(item => item.id)).toEqual(['b-1', 'b-2']);
  });

  it('当组件在请求返回前全部卸载时，应丢弃该请求结果', async () => {
    const pending = deferred<ReturnType<typeof configs>>();
    listBuildConfigs.mockReturnValueOnce(pending.promise);
    mount().stop();
    pending.resolve(configs('stale-1', 'stale-2'));
    await flushPromises();

    const next = mount();
    expect(next.buildConfigs.value).toEqual([]);
    await flushPromises();
    expect(next.buildConfigs.value.map(item => item.id)).toEqual(['default', 'gpu']);
  });

  it('当构建来源不再是代码仓库时应清空列表，切回后重新请求', async () => {
    const consumer = mount();
    await flushPromises();

    store.appDetail.buildConfig.sourceType = 'pipeline';
    await flushPromises();
    expect(consumer.buildConfigs.value).toEqual([]);
    await consumer.fetchBuildConfigs();
    expect(listBuildConfigs).toHaveBeenCalledOnce();

    store.appDetail.buildConfig.sourceType = 'codeRepository';
    await flushPromises();
    expect(listBuildConfigs).toHaveBeenCalledTimes(2);
    expect(consumer.buildConfigs.value).toHaveLength(2);
  });

  it.each(['helm', 'agones'])('当应用为 %s 时，不应请求构建配置列表', async appType => {
    store.appType = appType;
    const consumer = mount();
    await consumer.fetchBuildConfigs();
    expect(listBuildConfigs).not.toHaveBeenCalled();
    expect(consumer.supportsMultiBuildConfig.value).toBe(false);
  });

  it('当只有一份构建配置时，不应启用多份配置交互', async () => {
    listBuildConfigs.mockResolvedValue(configs('default'));
    const consumer = mount();
    await flushPromises();
    expect(consumer.supportsMultiBuildConfig.value).toBe(false);
    expect(consumer.defaultBuildConfig.value?.id).toBe('default');
  });
});
