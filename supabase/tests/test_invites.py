"""invites: how the superadmin adds a user (migration 0014, docs/MULTIUSER-PLAN.md §16)."""
import json
import uuid

import psycopg
import pytest
from conftest import act, as_postgres, savepoint_raises, signup


def invite(db, email, username=None, role="student", cohort=None, note=None):
    db.execute("insert into public.invites (email, username, role, cohort_id, note) values (%s, %s, %s, %s, %s)",
               (email, username, role, cohort, note))


def profile(db, uid):
    return db.execute("select username, role from public.profiles where id = %s", (uid,)).fetchone()


# ---------------------------------------------------------------- who may write the roster
def test_only_the_superadmin_writes_invites(db, users):
    act(db, users["boss"])
    invite(db, "new@example.org", "newbie")
    assert db.execute("select count(*) from public.invites").fetchone()[0] == 1

    for who in ("adam", "alice"):                      # an admin reads it, a student sees nothing
        as_postgres(db); act(db, users[who])
        savepoint_raises(db, psycopg.errors.InsufficientPrivilege,
                         "insert into public.invites (email, username) values ('x@example.org', 'xxx')")
        seen = db.execute("select count(*) from public.invites").fetchone()[0]
        assert seen == (1 if who == "adam" else 0)

    # a delete or an update the policy refuses is not an error: the row is simply not there to change
    as_postgres(db); act(db, users["adam"])
    assert db.execute("delete from public.invites").rowcount == 0
    assert db.execute("update public.invites set role = 'admin'").rowcount == 0
    as_postgres(db)
    assert db.execute("select role from public.invites").fetchone()[0] == "student"


def test_an_invite_cannot_hand_out_the_superadmin_role(db, users):
    act(db, users["boss"])
    savepoint_raises(db, psycopg.errors.CheckViolation,
                     "insert into public.invites (email, role) values ('x@example.org', 'superadmin')")


# ---------------------------------------------------------------- the row is checked while the form is open
def test_refuses_an_address_or_a_name_that_is_already_here(db, users):
    act(db, users["boss"])
    savepoint_raises(db, psycopg.errors.UniqueViolation, "insert into public.invites (email) values ('alice@example.org')")
    savepoint_raises(db, psycopg.errors.UniqueViolation,
                     "insert into public.invites (email, username) values ('new@example.org', 'alice')")
    invite(db, "new@example.org", "newbie")
    savepoint_raises(db, psycopg.errors.UniqueViolation, "insert into public.invites (email) values ('new@example.org')")
    savepoint_raises(db, psycopg.errors.UniqueViolation,
                     "insert into public.invites (email, username) values ('other@example.org', 'newbie')")


def test_the_address_and_the_name_have_to_look_right(db, users):
    act(db, users["boss"])
    for bad in ("NEW@example.org", " new@example.org", "new@example", "newexample.org", "a@b.c" * 60):
        savepoint_raises(db, psycopg.errors.CheckViolation,
                         "insert into public.invites (email) values (%s)", (bad,))
    for bad in ("Newbie", "ne", "new bie", "n" * 33):
        savepoint_raises(db, psycopg.errors.CheckViolation,
                         "insert into public.invites (email, username) values ('new@example.org', %s)", (bad,))


def test_the_client_cannot_forge_who_wrote_the_row(db, users):
    act(db, users["boss"])
    db.execute("insert into public.invites (email, username, created_by, created_at, used_at, used_by) "
               "values ('new@example.org', 'newbie', %s, '2000-01-01', '2000-01-01', %s)",
               (users["alice"], users["alice"]))
    row = db.execute("select created_by, created_at > '2020-01-01', used_at, used_by from public.invites").fetchone()
    assert row == (users["boss"], True, None, None)


def test_the_server_side_insert_may_name_who_asked(db, users):
    """tools/vps/backend/add-user.sh writes the row as postgres, where there is no JWT to read."""
    as_postgres(db)
    db.execute("insert into public.invites (email, username, created_by) values ('new@example.org', 'newbie', %s)",
               (users["boss"],))
    assert db.execute("select created_by from public.invites").fetchone()[0] == users["boss"]


# ---------------------------------------------------------------- sign-up consumes it
def test_signup_takes_the_name_role_and_group_from_the_invite(db, users):
    as_postgres(db)
    cohort = db.execute("insert into public.cohorts (name, created_by) values ('Group 7', %s) returning id",
                        (users["boss"],)).fetchone()[0]
    act(db, users["boss"])
    invite(db, "yaroslav@example.org", "yaroslav_m", role="admin", cohort=cohort, note="group 7, by phone")
    as_postgres(db)
    uid = signup(db, "typed_his_own_name", email="yaroslav@example.org")
    assert profile(db, uid) == ("yaroslav_m", "admin")
    assert db.execute("select count(*) from public.cohort_members where cohort_id = %s and user_id = %s",
                      (cohort, uid)).fetchone()[0] == 1
    # the role did not appear out of nowhere: the audit log says who handed it out
    assert db.execute("select actor, new_role from public.role_audit where target = %s", (uid,)).fetchone() == (users["boss"], "admin")
    used = db.execute("select used_at is not null, used_by from public.invites where email = 'yaroslav@example.org'").fetchone()
    assert used == (True, uid)


def test_an_invite_without_a_name_lets_the_student_keep_his_own(db, users):
    act(db, users["boss"])
    invite(db, "free@example.org")
    as_postgres(db)
    uid = signup(db, "jarikon1234", email="free@example.org")
    assert profile(db, uid) == ("jarikon1234", "student")
    # ... and it still has to be a valid name
    savepoint_raises(db, psycopg.errors.InvalidParameterValue,
                     "insert into auth.users (id, email, raw_user_meta_data) values (%s, 'free2@example.org', %s)",
                     (uuid.uuid4(), json.dumps({"username": "No"})))


def test_a_used_invite_is_history(db, users):
    act(db, users["boss"])
    invite(db, "new@example.org", "newbie")
    as_postgres(db)
    uid = signup(db, "newbie", email="new@example.org")
    act(db, users["boss"])
    savepoint_raises(db, psycopg.errors.InsufficientPrivilege, "update public.invites set note = 'too late'")
    as_postgres(db)
    # the same address cannot be invited again: the account exists now
    act(db, users["boss"])
    savepoint_raises(db, psycopg.errors.UniqueViolation, "insert into public.invites (email) values ('new@example.org')")
    as_postgres(db)
    assert db.execute("select used_by from public.invites").fetchone()[0] == uid


def test_signing_up_without_an_invite_is_unchanged(db, users):
    uid = signup(db, "stranger")
    assert profile(db, uid) == ("stranger", "student")
    assert db.execute("select count(*) from public.cohort_members where user_id = %s", (uid,)).fetchone()[0] == 0


def test_a_deleted_invite_stops_working(db, users):
    act(db, users["boss"])
    invite(db, "new@example.org", "newbie", role="admin")
    db.execute("delete from public.invites where email = 'new@example.org'")
    as_postgres(db)
    uid = signup(db, "newbie", email="new@example.org")
    assert profile(db, uid) == ("newbie", "student")


def test_a_group_deleted_before_the_student_arrives(db, users):
    as_postgres(db)
    cohort = db.execute("insert into public.cohorts (name, created_by) values ('Group 8', %s) returning id",
                        (users["boss"],)).fetchone()[0]
    act(db, users["boss"])
    invite(db, "new@example.org", "newbie", cohort=cohort)
    as_postgres(db)
    db.execute("delete from public.cohorts where id = %s", (cohort,))
    uid = signup(db, "newbie", email="new@example.org")      # the invite still works, without a group
    assert profile(db, uid) == ("newbie", "student")
    assert db.execute("select count(*) from public.cohort_members where user_id = %s", (uid,)).fetchone()[0] == 0
