"""Migration 0018: accounts that had a theme are switched to carbon once; what they pick later stays."""
import json
import pathlib

from conftest import act, as_postgres, savepoint_raises
from psycopg import errors

SQL = (pathlib.Path(__file__).resolve().parents[1] / "migrations/0018_carbon_once.sql").read_text()
BODY = SQL.split("\nbegin;\n")[1].rsplit("commit;", 1)[0]   # the test runs inside a transaction of its own


def save(db, uid, data):
    """What the browser does (assets/account.js putDoc)."""
    act(db, uid)
    db.execute("""insert into public.user_settings (user_id, data) values (auth.uid(), %s)
                  on conflict (user_id) do update set data = excluded.data""", (json.dumps(data),))
    as_postgres(db)


def row(db, uid):
    return db.execute("select data, updated_at from public.user_settings where user_id = %s", (uid,)).fetchone()


def before_the_switch(db):
    db.execute("alter table public.user_settings drop column theme_before_carbon")


def test_an_old_theme_becomes_carbon_and_nothing_else_changes(db, users):
    before_the_switch(db)
    save(db, users["alice"], {"theme": "daylight", "readyOnly": True, "notesPanel": True, "firmwarePath": "inav", "lessonTips": False})
    save(db, users["bob"], {"theme": "dark", "skin": "soft-light", "resumeOnOpen": True})
    old = row(db, users["alice"])[1]
    db.execute(BODY)
    data, version = row(db, users["alice"])
    assert data == {"theme": "carbon", "readyOnly": True, "notesPanel": True, "firmwarePath": "inav", "lessonTips": False}
    assert db.execute("select theme_before_carbon from public.user_settings where user_id = %s", (users["alice"],)).fetchone()[0] == {"theme": "daylight"}
    assert version > old   # a second device that still holds the old theme sees a newer row and takes carbon
    assert row(db, users["bob"])[0] == {"theme": "carbon", "resumeOnOpen": True}


def test_an_account_without_a_theme_is_not_touched(db, users):
    before_the_switch(db)
    save(db, users["alice"], {"notesPanel": True})
    save(db, users["bob"], {"theme": "carbon"})
    old = row(db, users["alice"]), row(db, users["bob"])
    db.execute(BODY)
    assert (row(db, users["alice"]), row(db, users["bob"])) == old


def test_a_later_choice_and_a_new_account_stay_when_the_file_runs_again(db, users):
    before_the_switch(db)
    save(db, users["alice"], {"theme": "daylight"})
    save(db, users["bob"], {"notesPanel": True})
    db.execute(BODY)
    save(db, users["alice"], {"theme": "cryo"})       # picked after the switch
    save(db, users["bob"], {"theme": "pcb"})          # had no theme at the switch
    save(db, users["carol"], {"theme": "neural"})     # a new account
    db.execute(BODY)
    assert [row(db, users[u])[0]["theme"] for u in ("alice", "bob", "carol")] == ["cryo", "pcb", "neural"]


def test_the_undo_in_the_file_gives_the_old_theme_back_unless_another_was_picked(db, users):
    before_the_switch(db)
    for u in ("alice", "bob"):
        save(db, users[u], {"theme": "daylight", "notesPanel": True})
    save(db, users["carol"], {"theme": "carbon"})
    db.execute(BODY)
    save(db, users["bob"], {"theme": "cryo"})
    undo = [line[2:].strip() for line in SQL.split("Undo")[1].split("\nbegin;")[0].splitlines()[1:]]
    db.execute(" ".join(undo))
    assert row(db, users["alice"])[0] == {"theme": "daylight", "notesPanel": True}
    assert row(db, users["bob"])[0] == {"theme": "cryo"}
    assert row(db, users["carol"])[0] == {"theme": "carbon"}


def test_the_mark_is_not_for_the_browser_to_write(db, users):
    save(db, users["alice"], {"theme": "cryo"})
    act(db, users["alice"])
    savepoint_raises(db, errors.InsufficientPrivilege, "update public.user_settings set theme_before_carbon = '{}' where user_id = auth.uid()")
