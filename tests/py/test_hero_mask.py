"""tools/img/make_hero_mask.py: the lesson header mask (docs/LESSON-IMAGES.md)."""
import importlib.util
from pathlib import Path

import pytest

# the mask builder is the only thing in this repository that needs them; a bare checkout should skip, not fail
np = pytest.importorskip("numpy")
Image = pytest.importorskip("PIL.Image")

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("make_hero_mask", ROOT / "tools/img/make_hero_mask.py")
mk = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mk)


@pytest.fixture()
def photo(tmp_path):
    """A tall frame with one hard-edged object in the middle on a nearly flat background."""
    rng = np.random.default_rng(7)
    a = rng.integers(99, 102, size=(900, 1600), dtype=np.uint8)   # film grain, not texture
    a[250:650, 650:950] = 240                      # a bright block: four strong edges
    p = tmp_path / "photo.png"
    Image.fromarray(a, mode="L").save(p)
    return p


def test_the_mask_is_white_with_alpha_edges(photo):
    img = mk.build(photo)
    arr = np.asarray(img)
    assert img.mode == "RGBA"
    assert (arr[..., :3] == 255).all(), "the colour comes from the page, so the pixels stay white"
    assert arr[..., 3].max() == 255 and arr[..., 3].min() == 0


def test_the_band_keeps_its_shape(photo):
    img = mk.build(photo, crop=0.61)
    assert img.size[0] == 1200
    assert abs(img.size[1] / img.size[0] - 0.61) < 0.02


def test_alpha_is_quantised_so_the_file_stays_small(photo):
    arr = np.asarray(mk.build(photo, levels=5))
    assert len(np.unique(arr[..., 3])) <= 5


def test_the_edges_are_where_the_object_is(photo):
    """The block's outline must be the opaque part, not the noise around it."""
    arr = np.asarray(mk.build(photo, crop=0.56))
    alpha = arr[..., 3].astype(float)
    h, w = alpha.shape
    middle = alpha[:, int(w * 0.40):int(w * 0.70)].mean()
    edges = np.concatenate([alpha[:, :int(w * 0.20)], alpha[:, int(w * 0.80):]], axis=1).mean()
    assert middle > edges * 1.5


def test_a_higher_threshold_leaves_less_ink(photo):
    low = np.asarray(mk.build(photo, lo=40))[..., 3].mean()
    high = np.asarray(mk.build(photo, lo=85))[..., 3].mean()
    assert high < low


def test_the_written_file_is_a_webp_the_build_accepts(photo, tmp_path):
    dst = tmp_path / "out.webp"
    assert mk.main(["make_hero_mask.py", str(photo), str(dst)]) == 0
    assert dst.is_file()
    with Image.open(dst) as im:
        assert im.format == "WEBP" and im.mode == "RGBA" and im.size[0] == 1200
