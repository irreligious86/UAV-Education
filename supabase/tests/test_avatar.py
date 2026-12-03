"""Profile picture: owner only, data URL of a small image only (supabase/migrations/0009_profile_avatar.sql)."""
import pytest
from psycopg import errors

from conftest import act, savepoint_raises

PNG = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=="


def test_owner_sets_and_clears_own_avatar(db, users):
    act(db, users["alice"])
    assert db.execute("update public.profiles set avatar = %s where id = %s", (PNG, users["alice"])).rowcount == 1
    assert db.execute("select avatar from public.profiles where id = %s", (users["alice"],)).fetchone() == (PNG,)
    assert db.execute("update public.profiles set avatar = null where id = %s", (users["alice"],)).rowcount == 1


@pytest.mark.parametrize("who", ["bob", "adam", "boss"])
def test_nobody_sets_someone_elses_avatar(db, users, who):
    act(db, users[who])
    assert db.execute("update public.profiles set avatar = %s where id = %s", (PNG, users["alice"])).rowcount == 0


@pytest.mark.parametrize("bad", [
    "https://evil.example/a.png",                      # no remote images
    "data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=",      # no SVG (scripts)
    "data:text/html;base64,PGI+PC9iPg==",
    "data:image/png;base64,abc def",
    "data:image/png;base64," + "A" * 120000,          # too large
])
def test_avatar_shape(db, users, bad):
    act(db, users["alice"])
    savepoint_raises(db, errors.CheckViolation, "update public.profiles set avatar = %s where id = %s", (bad, users["alice"]))


def test_avatar_update_does_not_open_other_columns(db, users):
    act(db, users["alice"])
    savepoint_raises(db, errors.InsufficientPrivilege, "update public.profiles set avatar = %s, role = 'admin' where id = %s", (PNG, users["alice"]))
