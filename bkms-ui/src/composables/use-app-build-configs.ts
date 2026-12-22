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

import { computed, onScopeDispose, ref, watch } from 'vue';

import { type BuildConfigProfile, BuildConfigsService } from '~/api/modules/build-configs';
import { isHelmLikeAppType } from '~/composables/app-type';
import { useAppDetail } from '~/stores/app-detail';

/** 同时挂载的组件共用一份构建配置列表，全部卸载后释放。 */
const buildConfigs = ref<BuildConfigProfile[]>([]);
const buildConfigsLoaded = ref(false);
const buildConfigsLoadFailed = ref(false);
let sharedAppID = '';
let pendingRequest: Promise<void> | undefined;
let consumerCount = 0;

/** 应用构建配置列表。Helm、Agones 保持原有构建交互，不加载多份构建配置。 */
export function useAppBuildConfigs() {
  const appDetailStore = useAppDetail();

  const isHelmLike = computed(() => isHelmLikeAppType(appDetailStore.appType || appDetailStore.appDetail?.type));
  const sourceType = computed(() => appDetailStore.appDetail?.buildConfig?.sourceType);
  /** 非 Helm 的代码仓库应用才支持多份构建配置。 */
  const supportsMultiBuildConfig = computed(
    () => !isHelmLike.value && sourceType.value === 'codeRepository' && buildConfigs.value.length > 1,
  );
  const defaultBuildConfig = computed(() => buildConfigs.value.find(item => item.isDefault) ?? buildConfigs.value[0]);

  function getTargetAppID() {
    return !isHelmLike.value && sourceType.value === 'codeRepository' ? appDetailStore.appID || '' : '';
  }

  /** 拉取构建配置列表。列表接口保证默认配置排在最前。 */
  async function fetchBuildConfigs() {
    const appID = getTargetAppID();
    if (!appID) {
      resetSharedBuildConfigs();
      return;
    }
    await loadSharedBuildConfigs(appID);
  }

  function findBuildConfig(id?: string) {
    return buildConfigs.value.find(item => item.id === id);
  }

  consumerCount += 1;
  onScopeDispose(() => {
    consumerCount -= 1;
    if (!consumerCount) resetSharedBuildConfigs();
  });

  watch(
    [() => appDetailStore.appID, isHelmLike, sourceType],
    () => {
      const appID = getTargetAppID();
      if (appID && appID === sharedAppID) return;
      void fetchBuildConfigs();
    },
    { immediate: true },
  );

  return {
    buildConfigs,
    buildConfigsLoaded,
    buildConfigsLoadFailed,
    defaultBuildConfig,
    fetchBuildConfigs,
    findBuildConfig,
    supportsMultiBuildConfig,
  };
}

/** 同一应用已有进行中的请求时直接复用。 */
function loadSharedBuildConfigs(appID: string) {
  if (sharedAppID !== appID) resetSharedBuildConfigs(appID);
  if (pendingRequest) return pendingRequest;
  const request = Promise.resolve()
    .then(() => BuildConfigsService.list({ appID }))
    .catch(() => null)
    .then(items => {
      if (pendingRequest !== request) return;
      pendingRequest = undefined;
      buildConfigsLoadFailed.value = items === null;
      buildConfigsLoaded.value = true;
      buildConfigs.value = Array.isArray(items) ? items : [];
    });
  pendingRequest = request;
  return request;
}

function resetSharedBuildConfigs(appID = '') {
  sharedAppID = appID;
  pendingRequest = undefined;
  buildConfigsLoaded.value = false;
  buildConfigsLoadFailed.value = false;
  if (buildConfigs.value.length) buildConfigs.value = [];
}
