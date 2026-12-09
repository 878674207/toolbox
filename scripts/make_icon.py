"""从生成的 PNG 创建 Windows / macOS 全套应用图标（需要 Pillow）。"""
from pathlib import Path

from PIL import Image, ImageOps


def main():
    icons = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
    source = icons / "toolbox-generated.png"
    with Image.open(source) as image:
        base = ImageOps.pad(image.convert("RGBA"), (1024, 1024), color=(0, 0, 0, 0))

        # Windows 多尺寸 ICO
        base.save(icons / "icon.ico", format="ICO", sizes=[
            (16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256),
        ])

        # 通用 PNG（供 Tauri 窗口图标 / 托盘图标 / 打包器使用）
        base.resize((32, 32), Image.Resampling.LANCZOS).save(icons / "32x32.png")
        base.resize((128, 128), Image.Resampling.LANCZOS).save(icons / "128x128.png")
        base.resize((256, 256), Image.Resampling.LANCZOS).save(icons / "128x128@2x.png")
        base.resize((512, 512), Image.Resampling.LANCZOS).save(icons / "icon.png")

        # macOS 多尺寸 ICNS
        base.save(icons / "icon.icns", format="ICNS")

    print(f"已生成全平台图标至 {icons}")


if __name__ == "__main__":
    main()
