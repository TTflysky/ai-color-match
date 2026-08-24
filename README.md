# AI追色

根据原图和目标图提取颜色风格，生成可复用的 3D LUT，并为 Photoshop、视频调色软件和 Lightroom 提供对应的导入文件。

完整开发说明见：[开发说明.md](./开发说明.md)

## HTML Demo

原型位于 [`demo/`](./demo/)，可直接打开 [`demo/index.html`](./demo/index.html) 测试。当前 Demo 支持：

- 原图和目标风格图的导入入口与拖拽区域
- 配对追色预览（RGB 通道增益/偏移的 MVP 算法）
- 追色强度、明暗、饱和度和保护开关
- 结果、分割、原图三种预览
- 生成 33³ `.cube` LUT

Demo 使用浏览器本地 Canvas 处理图片，不上传图片。它用于验证交互和算法闭环，不代表最终的专业级 3D LUT 拟合质量。

## Windows Demo 封装

安装依赖后运行：

```powershell
npm.cmd run pack:win
```

便携版输出到 `release/`，解压后双击 `electron.exe` 即可启动，不需要安装程序。当前封装仍使用浏览器 Canvas 的 MVP 追色算法，正式版需要把颜色拟合核心升级为专业 3D LUT 和 Lightroom Profile 导出。
