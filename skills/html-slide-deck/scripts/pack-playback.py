"""Pack one trusted offline-build-template HTML and only its referenced local clips."""
import argparse
import json
import os
import re
import unicodedata
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import unquote
from zipfile import ZIP_DEFLATED, ZipFile


class Clips(HTMLParser):
    def __init__(self):
        super().__init__()
        self.names = set()

    def handle_starttag(self, tag, attrs):
        src = dict(attrs).get("data-clip")
        if tag != "button" or src is None:
            return
        name = unquote(src, errors="strict")
        if not re.fullmatch(r"media/[^/]+\.(?:mp4|webm)", name, re.IGNORECASE) or any(
            ch not in " _().-" and unicodedata.category(ch)[0] not in "LMN" for ch in name[6:]
        ):
            raise ValueError("影片必須是 media/ 下的單一 MP4 或 WebM 檔名")
        self.names.add(name)


def pack(html, output, speaker):
    if html.suffix.lower() != ".html" or output.suffix.lower() != ".zip":
        raise ValueError("請指定 HTML 和新的 ZIP 檔名")
    if speaker and not output.name.endswith(".private.zip"):
        raise ValueError("私密講者包檔名必須以 .private.zip 結尾")
    data = html.read_bytes()
    text = data.decode("utf-8")
    # poll-slides.mjs 產生的設定必須是可辨識的模擬版，或明確指定私密講者包。
    if not speaker and "POLL_CFG" in text:
        configs = re.findall(r"<script>\s*window\.POLL_CFG\s*=\s*(.*?)\s*;\s*</script>", text, re.S)
        if len(configs) != 1:
            raise ValueError("無法確認投票模式，請使用模擬版")
        cfg = json.loads(configs[0])
        if not isinstance(cfg, dict) or "key" in cfg or not cfg.get("sim"):
            raise ValueError("含控場設定。請改用模擬版，或用 --speaker 製作私密講者包")
    clips = Clips()
    clips.feed(text)
    clips.close()
    for name in clips.names:
        src = html.parent / name
        if src.is_symlink() or src.parent.is_symlink() or not src.is_file() or not src.stat().st_size:
            raise ValueError(f"短片缺漏、空白或為符號連結：{name}")
    # 不掃描整個 dist，避免把同目錄的其他講者檔、備份、舊影片意外加入。
    with open(output, "xb", opener=lambda p, flags: os.open(p, flags, 0o600)) as dest:
        with ZipFile(dest, "w") as archive:
            archive.writestr("speaker-private.html" if speaker else "index.html", data, compress_type=ZIP_DEFLATED)
            for name in sorted(clips.names):
                archive.write(html.parent / name, name)
    print(f"已打包 1 份 HTML 和 {len(clips.names)} 支短片" + ("，講者專用，勿外傳" if speaker else ""))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("html", type=Path)
    parser.add_argument("output", type=Path)
    parser.add_argument("--speaker", action="store_true", help="私密講者專用，輸出 .private.zip")
    args = parser.parse_args()
    try:
        pack(args.html, args.output, args.speaker)
    except (ValueError, OSError) as error:
        parser.error(str(error))
