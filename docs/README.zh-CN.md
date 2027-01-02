# 文档中心

简体中文 | [English](./README.md)

本目录提供 `@wmy2981/plugin-settings-panel-siyuan` 从**库自身开发、测试、构建、发版**到**在思源插件中完整接入与扩展**的全流程文档。

## 文档导航

| 文档 | 适用对象 | 核心内容 |
| --- | --- | --- |
| [development.zh-CN.md](./development.zh-CN.md) | 本库维护者 / 贡献者 | 环境搭建、分支与提交规范、目录职责、代码约束、新增字段/配置项标准流程、测试编写、本地联调与 npm 发版全流程 |
| [architecture.zh-CN.md](./architecture.zh-CN.md) | 维护者 / 深度定制者 | 分层架构图、面板生命周期、独立设置窗口 `ownerDocument` 隔离、多插件 CSS 作用域隔离、即改即存与回滚、搜索/折叠/移动端滑动与双存储引擎原理 |
| [integration-guide.zh-CN.md](./integration-guide.zh-CN.md) | 思源插件开发者 | 安装、单文件/分文件/自定义存储接入、分组条目与独立顶层行、37 种控件全示例、全量配置项与热更新 API、内置设置项工厂、23 语种 i18n 与常见问题排查 |

## 推荐阅读路径

1. **想把本依赖接入自己的思源插件**：直接阅读 [integration-guide.zh-CN.md](./integration-guide.zh-CN.md)。
2. **想参与开发、修复问题或新增面板能力**：先读 [development.zh-CN.md](./development.zh-CN.md)，再结合 [architecture.zh-CN.md](./architecture.zh-CN.md) 定位对应子模块。
3. **想本地联调后再发版**：按 [development.zh-CN.md](./development.zh-CN.md) 的「本地联调与验收」及「版本发布全流程」逐步执行。
