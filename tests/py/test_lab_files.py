"""The «Файлы лабы» archives: committed zips match the tracked files, and lesson pages link the right ones."""
import subprocess
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
FILES = ROOT / "files"


def tracked(prefix):
    out = subprocess.run(["git", "ls-files", "-z", "--", prefix], cwd=ROOT, capture_output=True, check=True).stdout
    return sorted(x for x in out.decode().split("\0") if x)


def test_every_examples_folder_has_a_zip_with_exactly_its_tracked_files():
    files = tracked("examples")
    dirs = sorted({f.split("/")[1] for f in files if f.count("/") >= 2})
    assert dirs and sorted(p.stem for p in FILES.glob("*.zip") if p.name != "uav-course-files.zip") == dirs
    for d in dirs:
        with zipfile.ZipFile(FILES / f"{d}.zip") as z:
            assert z.namelist() == [f for f in files if f.startswith(f"examples/{d}/")]
            assert all((ROOT / n).read_bytes() == z.read(n) for n in z.namelist())


def test_course_zip_holds_examples_and_tools_lua():
    with zipfile.ZipFile(FILES / "uav-course-files.zip") as z:
        assert z.namelist() == tracked("examples") + tracked("tools/lua")
        assert not [n for n in z.namelist() if "__pycache__" in n or n.endswith(".pyc")]


def test_lesson_with_examples_links_its_zip_and_one_without_does_not():
    page = (ROOT / "en" / "m" / "mav-services.html").read_text(encoding="utf-8")
    assert 'data-lab-files' in page and 'href="../../files/mavlink.zip" download' in page
    assert 'href="../../files/uav-course-files.zip" download' in page
    ru = (ROOT / "m" / "mav-services.html").read_text(encoding="utf-8")
    assert 'href="../files/mavlink.zip" download' in ru
    assert 'data-lab-files' not in (ROOT / "m" / "aero-wing.html").read_text(encoding="utf-8")


def test_service_worker_never_caches_lab_zips():
    sw = (ROOT / "sw.js").read_text(encoding="utf-8")
    assert 'url.pathname.includes("/files/") && url.pathname.endsWith(".zip")) return;' in sw
