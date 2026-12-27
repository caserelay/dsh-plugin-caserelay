# CaseRelay for DeepSeek Harness

本地技术预览版，面向 DeepSeek Harness 0.3.0-rc.5。插件提供项目创建、环境读取和 Ego Lite 连接检查。批量验收、报告和同步的设计见 [技术设计](docs/design.md)。

## 使用

1. 在 Harness 中选择本地文件夹，打开一个会话，进入侧栏的 **CaseRelay**。建议首次体验使用空文件夹。
2. 确认页面展示的目录。填写名称及开发环境网址，或点击「填入 TodoMVC 示例」，再点击「创建项目」。插件写入 `config/env/default.json` 和 `config/env/development.json`。打开已有 Hub 工作区时点击「重新读取」查看环境。
3. 先在 Harness 配好模型，并确认本机 Ego Lite 已启动且 Agent 可以使用 ego-browser。点击「开始检查」后留在面板，即可查看排队和执行状态、核对结果及截图。检查使用独立的 Ego Lite 任务空间，只读访问 TodoMVC 演示站。

面板通过当前会话发送检查任务并接收 Agent 回复。只有本次回复确认占位文字正确且截图加载成功时才显示「通过」。截图保存在工作区的 `.caserelay/checks/` 下，可点击预览或下载。截图还没写入时，点击「重新读取截图」即可，无需再次执行。

打开与刷新项目直接读取工作区文件。创建项目只返回简短提示，聊天记录中不再写入项目配置 JSON。已有聊天记录保持不变。

## 本地开发

每台电脑准备 Node.js 22.14、pnpm 9 和 DeepSeek Harness 0.3.0-rc.5。在任意目录克隆仓库，进入插件根目录运行：

```sh
pnpm install --frozen-lockfile
pnpm dev
```

脚本先检查类型，启动 Vite 监听构建，等 Client 和 Host 都构建完成后将当前仓库链接到独立的 Web 配置，再从本机空闲端口启动 DSH。首次启动按提示登录。默认工作区位于开发目录下的 `workspace`，可用来测试创建项目。验证 Ego Lite 连接时，还需在这台电脑上启动 Ego Lite 并配置 ego-browser。

- 默认从 PATH 查找 `dsh`，macOS 还会查找系统和用户应用目录中的 DeepSeek Harness。其他安装位置可将环境变量 `DSH_BIN` 设为 CLI 的绝对路径。
- 开发目录默认为用户主目录下的 `.dsh-caserelay-dev`，可用 `CASERELAY_DEV_HOME` 指定其他独立目录。登录状态和测试数据保留在本机，换电脑后需重新登录。
- 使用 `pnpm dev --no-open` 可只打印访问地址。按 Ctrl+C 停止开发服务。

### 热更新

保存源码后，Vite 重新构建受影响的入口，DSH Web 负责热重载。开发脚本会在开发目录生成 `caserelay-dev.patch.yml`，通过 `--patch` 为当前进程启用 Host 代码监听。无需修改日常使用的 DSH 配置。

| 修改内容 | 生效方式 |
| --- | --- |
| Client 组件及样式 | DSH 重新挂载插件，页面无需刷新。未提交的表单内容可能重置 |
| Host 项目逻辑及命令注册 | DSH 在原进程中重新加载插件。点击「重新读取」或再次执行命令验证 |
| Vite 配置、插件清单、开发脚本或仓库位置 | 停止服务后重新运行 `pnpm dev` |

监听期间可运行 `pnpm typecheck` 检查类型。建议停止开发服务后再运行 `pnpm build`、`pnpm check` 或 `pnpm pack`，避免生产构建清空正在监听的 `dist`。

## 验证

运行 `pnpm check` 完成代码检查、类型检查、构建和全部测试。`pnpm test:unit` 直接测试源码，`pnpm test:bundle` 验证已构建的 Client 和 Host。发布前用 `pnpm pack` 生成本地安装包。
