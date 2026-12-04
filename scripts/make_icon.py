"""从生成的 PNG 创建 Windows 多尺寸图标（需要 Pillow）。"""
from pathlib import Path

from PIL import Image, ImageOps


def main():
    icons = Path(__file__).resolve().parent.parent / "src-tauri" / "icons"
    source = icons / "toolbox-generated.png"
    with Image.open(source) as image:
        image = ImageOps.pad(image.convert("RGBA"), (1024, 1024), color=(0, 0, 0, 0))
        image.save(icons / "icon.ico", format="ICO", sizes=[
            (16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256),
        ])
    print(f"已生成 {icons / 'icon.ico'}")


if __name__ == "__main__":
    main()
