# 图像与解剖数据

## 交互脑图

BodyParts3D, © The Database Center for Life Science licensed under CC Attribution 4.0 International.

- [BodyParts3D 官方许可](https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)
- [数据库论文](https://doi.org/10.1093/nar/gkn613)
- [OrganUI 的原始几何转换说明](https://github.com/organui/brain-3d/blob/main/docs/MODEL_PROVENANCE.md)
- [官方 4.0 OBJ 档案](https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST/isa_BP3D_4.0_obj_99.zip)

从 OrganUI 的 BodyParts3D 衍生几何选取左半球四个脑叶与左海马，加入来自官方 4.0 档案的左杏仁核 FJ1753、左岛叶 FJ1748 与左半球白质 FJ1758。原始 GLB 的 SHA-256 为 1e8d62f8579c195a85cf81790cd74b7d1d158e182f418767668089e209f0c478。坐标使用统一变换并量化。四个皮层图钉分别参考额中回 FJ1787、角回 FJ1732、额下回 FJ1744、颞中回 FJ1789 的左外侧位置。着色、光照、图钉、连线和交互为本项目的教学呈现。静态备用图由同一几何绘制。

渲染引擎中使用 Three.js 0.180.0，许可为 [MIT](licenses/three-LICENSE.txt)。

## 网页中的出版原图

- Irene Messina、Simone Bianco、Marco Sambin、Roberto Viviani（2015）图 1。[原刊图与授权](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2015.00956/full#F1)
- Lisa J. Burklund、J. David Creswell、Michael R. Irwin、Matthew D. Lieberman（2014）图 3。[原刊图与授权](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2014.00221/full#F3)

两张图均按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 使用，保留原图内容和图例。

## 生成视觉

ImageGen 生成主视觉和复盘卡空状态插图。主视觉提示为淡蓝紫影棚中的两片曲面铸玻璃与拱形透镜，保留左侧留白和暖色折射。卡片插图提示为半透明淡紫收纳套中的一张空白纸卡，两图均要求无文字、无人物。最终素材以 WebP 保存在本目录。科学机制图与解剖数据不使用生成图。
