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

import { cloneDeep } from 'lodash-es';
import { createPlatformBuildConfig } from '~/composables/use-platform-build';

import type { BuildConfigOutputObj, TagConfigOutputObj } from '~/@types/v1/app';
import type { ImageBuildConfigInput } from '~/@types/v1/builds';
import type { GitRepositoryConfig } from '~/composables/use-git-repository-credentials';

export interface BuilderData {
  imageBuildConfig?: ImageBuildConfigInput | null;
  name?: string;
  pipelineBuildConfig?: BuildConfigOutputObj['pipelineBuildConfig'] | null;
  repoBuildConfig?: null | RepoBuildConfig;
  sourceType?: string;
  tagConfig?: null | TagConfigOutputObj;
}

export type BuilderType = 'codeRepository' | 'imageRegistry' | 'pipeline';

export type RepoBuildConfig = GitRepositoryConfig & NonNullable<BuildConfigOutputObj['repoBuildConfig']>;

/** 首次配置代码库或从其他来源切到源码仓库时，所选默认分支在校验结果中的键。 */
export const NEW_CONFIG_KEY = '__new__';

/** 来源侧滑打开期间，单个代码库的分支列表和已选分支。 */
export interface SourceBranchSession {
  branches?: string[];
  replacements: Record<string, string>;
}

export const DEFAULT_PIPELINE_CONFIG: NonNullable<BuildConfigOutputObj['pipelineBuildConfig']> = {
  pipelineID: '',
  params: {},
};

/** 创建空的代码仓库构建草稿，平台通用构建字段与创建页保持一致。 */
export function createDefaultRepoConfig(): RepoBuildConfig {
  return {
    type: '',
    defaultBranch: '',
    repoAlias: '',
    repoURL: '',
    sourceDir: '',
    dockerfile: '',
    dockerBuildArgs: {},
    imageBuildMode: 'repositoryDockerfile',
    platformBuildConfig: createPlatformBuildConfig(),
  };
}

/** 打开表单前补齐平台构建嵌套字段，避免 ImageModeSelect 写回时缺少对象。 */
export function ensureRepoBuildFields(repo: RepoBuildConfig) {
  if (!repo.imageBuildMode) repo.imageBuildMode = 'repositoryDockerfile';
  if (!repo.dockerBuildArgs) repo.dockerBuildArgs = {};
  if (!repo.platformBuildConfig) {
    repo.platformBuildConfig = createPlatformBuildConfig();
    return;
  }
  if (!repo.platformBuildConfig.extraFiles) repo.platformBuildConfig.extraFiles = [];
  if (!repo.platformBuildConfig.commands) {
    repo.platformBuildConfig.commands = createPlatformBuildConfig().commands;
  }
}

export function extraFilesPlaceholder(t: (key: string) => string) {
  return `${t('每行一个，可填写文件路径或目录，相对构建目录，例如：')}\ndata/privatekey.pem\ncerts/`;
}

/** 将多行命令文本拆成后端需要的去空行列表。 */
export function parseCommandLines(value: string) {
  return value
    ? value
        .split('\n')
        .map(item => item.trim())
        .filter(Boolean)
    : [];
}

/** 按构建方式清理互斥字段；单阶段平台构建不提交构建镜像和打包文件。 */
export function sanitizeRepoBuildConfig(repo: RepoBuildConfig, requiresBuilderImage: boolean) {
  const next = cloneDeep(repo);
  if (next.imageBuildMode === 'platform') {
    next.dockerfile = '';
    if (!requiresBuilderImage && next.platformBuildConfig) {
      next.platformBuildConfig.builderImage = '';
      next.platformBuildConfig.extraFiles = [];
    }
  } else {
    // 提交时不会带上平台构建字段；这里保留空结构，保存失败后切回平台构建时表单仍可用
    next.platformBuildConfig = createPlatformBuildConfig();
  }
  return next;
}

/** 去掉产物目录首尾空格，失焦时和保存校验前各执行一次。 */
export function trimArtifactDir(repo?: null | RepoBuildConfig) {
  const platform = repo?.platformBuildConfig;
  if (platform?.artifactDir) platform.artifactDir = platform.artifactDir.trim();
}
