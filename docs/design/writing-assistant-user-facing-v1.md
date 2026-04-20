# Writing-Assistant 用户侧精简版开发文档 V1

## 1. 文档目标

本版文档用于约束 `Writing-Assistant` 后续迭代方向：  
先把它收敛成一个普通创作者也能直接理解和操作的前端入口，再逐步接入 `Creative Hub` 与现有小说资产主链。

本轮调整后的核心原则只有一句话：

`用户只看到自己能决定的操作，系统内部协作细节由平台托管。`

---

## 2. 当前产品定位

`Writing-Assistant` 不再作为“全量工作流后台配置台”直接暴露给普通用户，而是定位为：

1. 创作流程模板选择与编辑入口
2. 流程试运行与审核入口
3. 创作资产提交到 `Creative Hub` 前的编排准备区

以下能力仍保留，但不作为普通用户默认入口：

1. Agent Profile 细粒度编辑
2. Prompt Template / Prompt Binding 直接维护
3. 原始 Workflow JSON 手工编辑
4. 模型路由、内部编号、Prompt 资产 ID 等系统字段

这些能力应继续由系统托管，或在后续增加“高级模式”时以受控方式开放。

---

## 3. 用户可见范围

### 3.1 保留的一级能力

当前 `Writing-Assistant` 用户侧只保留两条主线：

1. `Workflow 模板`
2. `Workflow 运行详情`

### 3.2 页面原则

#### A. Workflow 模板页

用户应该只能处理这些信息：

1. 模板名称
2. 模板描述
3. 节点名称
4. 节点类型
5. 执行角色
6. 输入策略
7. 审核策略
8. 节点之间的流转关系
9. 试运行输入
10. 发布与保存动作

不应直接暴露：

1. `template key`
2. `node id`
3. `edge id`
4. `promptAssetKey`
5. `promptBindingId`
6. 原始 JSON 编辑器
7. 非用户可控的系统标签

#### B. Workflow 运行详情页

用户应该优先看到：

1. 当前运行状态
2. 步骤完成情况
3. 步骤摘要
4. 错误信息
5. 问题列表
6. 审核通过 / 驳回 / 重跑动作

不应默认压到用户面前：

1. Run ID 复制
2. Node ID
3. 模型内部记录
4. 原始 Prompt 全文
5. Input / Output 原始快照

这类内容可以放进 `技术详情` 折叠区，供排障时查看。

---

## 4. 交互重构要求

### 4.1 顶层导航

`Writing-Assistant` 顶部导航只保留用户主入口：

1. `工作流`

`Agents` 与 `Prompts` 页面暂不删除代码，但不再作为普通用户主导航暴露。

### 4.2 Workflow 编辑页

本页交互改成以下结构：

1. 模板选择区
2. 基础信息区
3. 流程编辑区
4. 试运行区

其中：

1. 基础信息区只保留 `名称` 与 `描述`
2. 系统自动生成内部编号，并仅做只读提示
3. 标签改为内部维护，不再要求普通用户填写
4. JSON 标签页移除

### 4.3 节点编辑器

节点编辑器只暴露：

1. 节点名称
2. 节点类型
3. 执行角色
4. 输入策略
5. 审核策略
6. 节点说明
7. 多 Agent 协作配置

节点编号、Prompt 绑定信息、内部资产键全部隐藏。

### 4.4 流转编辑器

边编辑器改成“路线配置”心智模型：

1. 选择入口节点
2. 选择出口节点
3. 配置每一条路线的起点、终点与触发条件

不允许要求用户直接输入边 ID 或逗号拼接结构化字段。

### 4.5 运行详情页

运行详情默认遵循：

1. 先摘要
2. 再问题
3. 最后动作

技术快照、Prompt、模型记录默认收起，放入折叠区。

---

## 5. 与 Creative Hub 的下一阶段整合方案

在完成用户侧精简之后，`Writing-Assistant` 与 `Creative Hub` 的连接要遵循“先提交候选资产，再进入创作中枢整理，最后写回正式作品”的三段式流程。

### 5.1 目标链路

用户在 `Writing-Assistant` 中跑出以下成果后：

1. 世界观
2. 角色设定
3. 章节草稿

可以执行：

1. `发送到创作中枢`

进入 `Creative Hub` 后，由中枢完成：

1. 结果归类
2. 补充整理
3. 人工确认
4. 写入指定小说项目

### 5.2 数据原则

必须坚持：

1. `WorkflowRun` 不是事实真源
2. `Creative Hub` 是整理与确认层
3. 正式小说资产仍写回现有 novel / world / character / chapter 体系

### 5.3 推荐新增能力

#### 前端

1. `Writing-Assistant` 结果卡片增加 `发送到创作中枢`
2. `Creative Hub` 增加 `来自 Writing-Assistant` 资产卡
3. `Creative Hub` 增加 `整理并写入作品`
4. 小说创建/选择弹窗支持把结果写入现有作品或新作品

#### 后端

1. 新增 `workflow candidate asset` 概念
2. 新增 `Writing-Assistant -> Creative Hub` 提交接口
3. 新增 `Creative Hub -> Novel assets` 确认写入接口
4. 保留来源链路、版本记录与提交人信息

---

## 6. 推荐 API 方向

### 6.1 Writing-Assistant 侧

1. `POST /api/writing-assistant/runs/:id/steps/:stepId/send-to-hub`
2. `GET /api/writing-assistant/runs/:id/assets`

### 6.2 Creative Hub 侧

1. `GET /api/creative-hub/workflow-assets`
2. `POST /api/creative-hub/workflow-assets/:id/accept`
3. `POST /api/creative-hub/workflow-assets/:id/commit-to-novel`

---

## 7. 前端迭代顺序

### Sprint A：完成用户侧精简

1. 收口导航
2. 移除内部字段输入
3. 隐藏调试型按钮
4. 增加按钮说明
5. 折叠技术详情

验收：

1. 用户不需要理解 `key / id / prompt binding` 也能完成一次流程编辑
2. 用户能从模板页直接完成试跑
3. 用户能在运行详情页完成审核与重跑

### Sprint B：打通 Creative Hub

1. 为步骤结果生成可发送资产
2. 在 `Creative Hub` 展示接收卡片
3. 增加整理与确认动作
4. 接入现有小说作品写入链路

验收：

1. 世界观 / 角色 / 章节内容可从 `Writing-Assistant` 发送到 `Creative Hub`
2. `Creative Hub` 可对结果进行整理
3. 整理后的结果可写入现有小说作品

---

## 8. 非目标

本阶段暂不做：

1. 重新开放 Agents 与 Prompts 普通用户编辑
2. 拖拽式流程图编辑器
3. WorkflowRun 直接写正式事实表
4. 绕过 `Creative Hub` 直接把任意运行结果塞进小说资产

---

## 9. 结论

后续 `Writing-Assistant` 的开发基线应从“技术后台”切换成“创作者工作台”。

判断一个功能是否该放进用户页面，可以只问两个问题：

1. 用户能否理解它的含义
2. 用户能否真实决定它的结果

如果两个问题有一个回答是否定的，这个功能就不应直接暴露在默认界面里。
