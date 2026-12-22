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
 * 构建配置多份管理门面：对页面暴露 UI 字段名，请求和类型复用生成的 BuildsService，
 * 并在 codeRepo/pipeline 与 repoBuildConfig/pipelineBuildConfig 之间转换。
 */
import { BuildsService } from '~/api/modules/v1/builds';
import { normalizeTagConfig } from '~/composables/use-tag-config';

import type { Config } from '~/api/interceptors';
import type { BuildConfigOutputObj, RepoBuildConfigOutputObj, TagConfigOutputObj } from '~/@types/v1/app';
import type {
  BuildConfigDetailOutputObj,
  CreateBuildConfigRequest,
  RepositoryBuildOptionsInput,
  UpdateBuildConfigContentRequest,
} from '~/@types/v1/builds';

/** 配置名称最长 32，与后端 SaveBuildConfigInput.Name 一致 */
export const BUILD_CONFIG_NAME_MAX_LENGTH = 32;

export interface BuildConfigProfile extends BuildConfigOutputObj {
  createdAt?: string;
  creator?: string;
  id: string;
  isDefault: boolean;
  name: string;
  updatedAt?: string;
  updatedBy?: string;
}

interface SaveContentRequest {
  appID: string;
  codeRepo?: RepoBuildConfigOutputObj;
  name: string;
  tagConfig?: null | TagConfigOutputObj;
}

/** 接口字段 codeRepo / image / pipeline / updater 转成页面使用的 repoBuildConfig / imageBuildConfig / pipelineBuildConfig / updatedBy。 */
function toProfile(item?: BuildConfigDetailOutputObj | null): BuildConfigProfile {
  return {
    createdAt: item?.createdAt,
    creator: item?.creator,
    id: item?.id || '',
    imageBuildConfig: item?.image,
    isDefault: !!item?.isDefault,
    name: item?.name || '',
    pipelineBuildConfig: item?.pipeline,
    repoBuildConfig: item?.codeRepo,
    sourceType: item?.sourceType,
    tagConfig: item?.tagConfig,
    updatedAt: item?.updatedAt,
    updatedBy: item?.updater,
  };
}

/** 单份配置只提交构建选项，代码库地址由来源接口维护 */
function toBuildOptions(repo?: null | RepoBuildConfigOutputObj): RepositoryBuildOptionsInput | undefined {
  if (!repo) return undefined;
  const imageBuildMode = repo.imageBuildMode === 'platform' ? 'platform' : 'repositoryDockerfile';
  return {
    defaultBranch: repo.defaultBranch || '',
    dockerBuildArgs: repo.dockerBuildArgs,
    dockerfile: imageBuildMode === 'platform' ? '' : repo.dockerfile,
    imageBuildMode,
    platformBuildConfig: imageBuildMode === 'platform' ? repo.platformBuildConfig : undefined,
    sourceDir: repo.sourceDir,
  };
}

function toSaveRequest(params: SaveContentRequest) {
  return {
    appID: params.appID,
    codeRepo: toBuildOptions(params.codeRepo),
    name: params.name,
    // 未设置推荐版本号时提交 null
    tagConfig: normalizeTagConfig(params.tagConfig) as CreateBuildConfigRequest['tagConfig'],
  };
}

export const BuildConfigsService = {
  create: async (params: SaveContentRequest, config?: Config) =>
    toProfile(await BuildsService.createBuildConfig(toSaveRequest(params), config)),

  getSource: BuildsService.getBuildSource,

  list: async (params: { appID: string }, config?: Config) => {
    const items = await BuildsService.listBuildConfigs(params, config);
    return (items || []).map(toProfile);
  },

  remove: BuildsService.deleteBuildConfig,

  saveWhole: BuildsService.updateBuildConfig,

  setDefault: async (params: { appID: string; configID: string }, config?: Config) =>
    toProfile(await BuildsService.setDefaultBuildConfig(params, config)),

  update: async (params: SaveContentRequest & { configID: string }, config?: Config) => {
    const request: UpdateBuildConfigContentRequest = { ...toSaveRequest(params), configID: params.configID };
    return toProfile(await BuildsService.updateBuildConfigContent(request, config));
  },

  updateSource: BuildsService.updateBuildSource,
};
