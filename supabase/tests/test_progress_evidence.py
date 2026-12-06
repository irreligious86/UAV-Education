"""Migration 0010: evidence per lab criterion in progress.data (docs/PROGRESS-STATUSES.md)."""
import json

import pytest
from psycopg import errors

from conftest import act, savepoint_raises, signup


def save(db, uid, data):
    db.execute("update public.progress set data = %s where user_id = %s", (json.dumps(data), uid))


def test_owner_saves_records_and_grader_evidence(db):
    uid = signup(db, "ev_owner")
    act(db, uid)
    data = {"checks": ["f-physics:lab:0"], "evidence": {
        "f-physics:lab:0": {"src": "record", "t": "T/W 3.4", "ts": 1},
        "f-physics:lab:2": {"src": "record", "v": {"hover": 31, "tw": 3.4}, "ts": 2},
        "bf-filters:lab:0": {"src": "grader", "key": "check_bf_log|filters|abc", "ts": 0}}}
    save(db, uid, data)
    got = db.execute("select data from public.progress where user_id = %s", (uid,)).fetchone()[0]
    assert got["evidence"] == data["evidence"]


def test_old_documents_without_evidence_still_valid(db):
    uid = signup(db, "ev_old")
    act(db, uid)
    save(db, uid, {"done": ["a"], "checks": ["a:lab:0"], "quiz": {}, "tasks": {}, "labs": []})


@pytest.mark.parametrize("bad", [
    [],                                                     # evidence must be an object
    "x",
    {"a:lab:0": "record"},                                  # entries must be objects
    {"a:lab:0": [1]},
    {"a:lab:0": {"src": "tick"}},                           # only record and grader are stored
    {"a:lab:0": {"t": "no source"}},
])
def test_malformed_evidence_rejected(db, bad):
    uid = signup(db, "ev_bad")
    act(db, uid)
    savepoint_raises(db, errors.CheckViolation, "update public.progress set data = %s where user_id = %s",
                     (json.dumps({"evidence": bad}), uid))


def test_size_cap_is_512_kb(db):
    uid = signup(db, "ev_size")
    act(db, uid)
    # random-looking text does not compress: about 300 KB passes now (the old cap was 256 KB) ...
    import hashlib
    blob = "".join(hashlib.sha256(str(i).encode()).hexdigest() for i in range(4800))   # 307200 characters
    save(db, uid, {"evidence": {"a:lab:0": {"src": "record", "t": blob[:300], "ts": 1}}, "labs": [{"pad": blob}]})
    # ... and about 600 KB is refused
    big = blob + "".join(hashlib.sha256(("x" + str(i)).encode()).hexdigest() for i in range(4800))
    savepoint_raises(db, errors.CheckViolation, "update public.progress set data = %s where user_id = %s",
                     (json.dumps({"labs": [{"pad": big}]}), uid))


# ------------------------------------------------------------------ migration 0011: practice control tests
def test_owner_saves_block_results(db):
    uid = signup(db, "blk_owner")
    act(db, uid)
    data = {"blocks": {"foundation": {"correct": 17, "total": 20, "ts": 1, "attempts": 2, "last": 3}}}
    save(db, uid, data)
    got = db.execute("select data from public.progress where user_id = %s", (uid,)).fetchone()[0]
    assert got["blocks"] == data["blocks"]


@pytest.mark.parametrize("bad", [[], "x", {"foundation": 17}, {"foundation": {"correct": "17", "total": 20}},
                                 {"foundation": {"total": 20}}])
def test_malformed_blocks_rejected(db, bad):
    uid = signup(db, "blk_bad")
    act(db, uid)
    savepoint_raises(db, errors.CheckViolation, "update public.progress set data = %s where user_id = %s",
                     (json.dumps({"blocks": bad}), uid))


# ------------------------------------------------------------------ migration 0013: qualification records
def test_owner_saves_qualification_records(db):
    uid = signup(db, "qual_owner")
    act(db, uid)
    data = {"quals": {"px4:peer:2026-12-20:r": {"direction": "px4", "mode": "peer", "date": "2026-12-20",
                                                 "verdict": "accepted", "gates": {"cap-px4-scratch:0": True}}}}
    save(db, uid, data)
    got = db.execute("select data from public.progress where user_id = %s", (uid,)).fetchone()[0]
    assert got["quals"] == data["quals"]


@pytest.mark.parametrize("bad", [[], "x", {"a": 1}, {"a": {"direction": "px4", "verdict": "accepted"}},
                                 {"a": {"direction": "px4", "verdict": 1, "gates": {}}}])
def test_malformed_quals_rejected(db, bad):
    uid = signup(db, "qual_bad")
    act(db, uid)
    savepoint_raises(db, errors.CheckViolation, "update public.progress set data = %s where user_id = %s",
                     (json.dumps({"quals": bad}), uid))
