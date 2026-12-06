import json
import re
import sys
from zipfile import ZipFile


def check_package(archive):
    files = archive.namelist()

    def read(name):
        assert files.count(name) == 1, f"Expected one packaged {name}"
        return archive.read(name)

    manifest = json.loads(read("manifest.json"))
    match = "https://chatgpt.com/*"

    assert manifest["manifest_version"] == 2
    assert sorted(manifest["permissions"]) == [match, "storage"], manifest["permissions"]
    for key in (
        "optional_permissions", "host_permissions", "optional_host_permissions",
        "web_accessible_resources", "externally_connectable", "user_scripts",
    ):
        assert key not in manifest, f"Unexpected manifest key {key}"

    [content] = manifest["content_scripts"]
    assert content["matches"] == [match], content["matches"]
    assert content["include_globs"] == [match], content.get("include_globs")
    for key in ("all_frames", "match_about_blank", "match_origin_as_fallback"):
        assert not content.get(key), f"Unexpected content script scope {key}"

    assert not any(name.startswith("test/") for name in files)
    assert manifest["commands"]["toggle-toc"]["suggested_key"]["default"]
    assert manifest["background"]["scripts"] and content["js"] and content["css"]
    popup = read(manifest["browser_action"]["default_popup"]).decode("utf-8")
    popup_files = re.findall(r'<(?:script|link|img)\b[^>]*\b(?:src|href)="([^"]+)"', popup)
    for name in {
        *manifest["background"]["scripts"], *content["js"], *content["css"],
        *manifest["icons"].values(), *popup_files,
    }:
        read(name)


if __name__ == "__main__":
    with ZipFile(sys.argv[1] if len(sys.argv) > 1 else "firefox.zip") as package:
        check_package(package)
    print("Firefox package scope and file references passed")
