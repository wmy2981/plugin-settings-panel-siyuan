# Documentation Center

[简体中文](./README.zh-CN.md) | English

This directory provides end-to-end documentation for `@wmy2981/plugin-settings-panel-siyuan`, covering everything from **library development, testing, building, and releasing** to **full integration and customization inside SiYuan Note plugins**.

## Documentation Index

| Document | Audience | Contents |
| --- | --- | --- |
| [development.md](./development.md) | Maintainers / Contributors | Environment setup, branching & commit conventions, directory responsibilities, coding constraints, standard workflows for adding fields/options, testing, local cross-repo verification, and the npm release process |
| [architecture.md](./architecture.md) | Maintainers / Power Users | Layered architecture diagram, panel lifecycle, independent settings window `ownerDocument` isolation, multi-plugin CSS scope isolation, immediate persistence & rollback, search/collapse/mobile swipe, and dual storage internals |
| [integration-guide.md](./integration-guide.md) | SiYuan Plugin Developers | Installation, single-file / multi-file / custom storage adapters, grouped items vs. standalone top-level rows, examples for all 29 field kinds, full configuration & live hot-update APIs, built-in settings factory, 23-locale i18n, and troubleshooting |

## Recommended Reading Paths

1. **Integrating this package into your SiYuan plugin**: Jump straight into [integration-guide.md](./integration-guide.md).
2. **Contributing, fixing bugs, or adding new panel features**: Read [development.md](./development.md) first, then use [architecture.md](./architecture.md) to locate the corresponding submodules.
3. **Verifying locally before releasing**: Follow the "Local Integration & Delivery Acceptance" and "Release Workflow (npm)" sections in [development.md](./development.md).
