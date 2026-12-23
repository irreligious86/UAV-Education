#!/usr/bin/env python3
"""Lab script of the lesson bf-custom.

Part 1: paste an old `diff all` into a trimmed Betaflight build and see, line by line, what the CLI answers
and whether `save` works. The script reads the build's own tables from a Betaflight 4.5.3 source tree
(cli/cli.c, cli/settings.c, cli/settings.h, fc/parameter_names.h) and keeps only the lines that survive the
preprocessor when the chosen options are switched off. The answers follow cliFeature(), cliSet(),
processCharacter(), cliBatch() and cliSave() of cli.c 4.5.3.

Part 2: flash budget. The size of the main code region FLASH1 is read from the linker scripts
src/link/stm32_flash_f411.ld and stm32_flash_f405.ld.

Usage:  python3 lab.py ~/src/betaflight-4.5.3
        python3 lab.py ~/src/betaflight-4.5.3 --without GPS LED_STRIP SERVOS --diff my_diff.txt
"""
import argparse
import re
import sys
from pathlib import Path

# Options that the cloud build switches on together with the one you remove, and so switches off with it.
# Read from target/common_pre.h ("#ifdef USE_GPS ... #define USE_GPS_RESCUE", "#if defined(USE_LED_STRIP)
# #define USE_LED_STRIP_STATUS_MODE") and target/common_post.h ("#ifndef USE_GPS #undef USE_GPS_PLUS_CODES").
DEPENDS = {
    "USE_GPS": ["USE_GPS_NMEA", "USE_GPS_UBLOX", "USE_GPS_RESCUE", "USE_GPS_PLUS_CODES", "USE_GPS_LAP_TIMER"],
    "USE_LED_STRIP": ["USE_LED_STRIP_STATUS_MODE"],
}
# Macros the model treats as defined besides USE_*: a cloud build for an F405 board.
PLATFORM = {"CLOUD_BUILD", "STM32F4", "STM32F405xx", "STM32F40_41xxx", "USE_CLI_BATCH"}

# The ten lines of the lesson, framed as `diff all` frames them: `batch start` first, `save` last.
LESSON_DIFF = """batch start
feature GPS
feature LED_STRIP
led 0 0,0::C:0
set serialrx_provider = CRSF
set motor_pwm_protocol = DSHOT600
set dshot_bidir = ON
set gps_provider = UBLOX
set gps_rescue_min_sats = 7
set ledstrip_profile = STATUS
set osd_vbat_pos = 2401
save
save"""  # the last `save` is the one you type by hand after reading the errors


def is_defined(name, off):
    if name in off:
        return False
    return name.startswith("USE_") or name in PLATFORM


def eval_if(expr, off):
    """#if expression the way the C preprocessor sees it: defined(X), !, &&, ||, numbers; others are 0."""
    expr = re.sub(r"/\*.*?\*/|//.*", "", expr)
    expr = re.sub(r"defined\s*\(\s*(\w+)\s*\)|defined\s+(\w+)",
                  lambda m: "1" if is_defined(m.group(1) or m.group(2), off) else "0", expr)
    expr = expr.replace("&&", " and ").replace("||", " or ")
    expr = re.sub(r"!(?!=)", " not ", expr)
    expr = re.sub(r"\b[A-Za-z_]\w*\b", lambda m: m.group(0) if m.group(0) in ("and", "or", "not") else "0", expr)
    return bool(eval(expr, {"__builtins__": {}}))


def active_lines(text, off):
    """Yield (line, guards) for every line the preprocessor keeps; guards are the open #if lines."""
    stack = []  # [taking, any_branch_taken, directive]
    for line in text.splitlines():
        s = line.strip()
        m = re.match(r"#\s*(ifdef|ifndef|if|elif|else|endif)\b(.*)", s)
        if m:
            kind, rest = m.group(1), m.group(2).strip()
            parent = all(f[0] for f in stack)
            if kind in ("ifdef", "ifndef", "if"):
                if kind == "if":
                    cond = eval_if(rest, off)
                else:
                    cond = is_defined(rest.split()[0], off) == (kind == "ifdef")
                stack.append([parent and cond, cond, s])
            elif kind == "elif":
                frame = stack[-1]
                cond = not frame[1] and eval_if(rest, off)
                frame[0] = all(f[0] for f in stack[:-1]) and cond
                frame[1] = frame[1] or cond
                frame[2] = s
            elif kind == "else":
                frame = stack[-1]
                frame[0] = all(f[0] for f in stack[:-1]) and not frame[1]
                frame[1] = True
                frame[2] = s
            else:
                stack.pop()
            continue
        if all(f[0] for f in stack):
            yield line, [f[2] for f in stack]


def block(text, start, end="\n};"):
    """The text from `start` to the first `end` after it (by default a line that is `};`)."""
    i = text.index(start)
    j = text.index(end, i)
    return text[i:j]


def load_build(src, off):
    main = Path(src) / "src" / "main"
    cli = (main / "cli" / "cli.c").read_text()
    settings_c = (main / "cli" / "settings.c").read_text()
    settings_h = (main / "cli" / "settings.h").read_text()
    names = dict(re.findall(r'#define\s+(PARAM_NAME_\w+)\s+"([^"]+)"',
                            (main / "fc" / "parameter_names.h").read_text()))

    commands = {}
    for line, guards in active_lines(block(cli, "const clicmd_t cmdTable[]"), off):
        m = re.search(r'CLI_COMMAND_DEF\("(\w+)"', line)
        if m:
            commands[m.group(1)] = guards
    all_commands = set(re.findall(r'CLI_COMMAND_DEF\("(\w+)"', block(cli, "const clicmd_t cmdTable[]")))

    features = re.findall(r'"([A-Z0-9_]*)"', block(cli, "static const char * const featureNames[]"))
    # cliFeature(): "#ifndef USE_GPS ... if (feature & FEATURE_GPS) { cliPrintLine("unavailable")"
    body = block(cli, "static void cliFeature(")
    unavailable = {feat for macro, feat in re.findall(r"#ifndef (USE_\w+)\s+if \(feature & FEATURE_(\w+)\)", body)
                   if macro in off}

    # lookup tables: the TABLE_* enum (settings.h) and lookupTables[] (settings.c) line up by position
    enum = [m.group(1) for line, _ in active_lines(block(settings_h, "TABLE_OFF_ON = 0", "} lookupTableIndex_e"), off)
            for m in [re.match(r"\s*(TABLE_\w+)", line)] if m]
    entries = [m.group(1) for line, _ in active_lines(block(settings_c, "const lookupTableEntry_t lookupTables[]"), off)
               for m in [re.search(r"LOOKUP_TABLE_ENTRY\((\w+)\)", line)] if m]
    tables = {}
    for table, entry in zip(enum, entries):
        m = re.search(r"const char \* const " + entry + r"\[\] = \{(.*?)\};", settings_c, re.S)
        if m:
            kept = "\n".join(line for line, _ in active_lines(m.group(1), off))
            tables[table] = re.findall(r'"([^"]*)"', kept)

    values, all_values = {}, set()
    rx = re.compile(r'\{\s*(?:"(\w+)"|(PARAM_NAME_\w+))\s*,\s*([^,]+),\s*\.config\.(\w+)\s*=\s*\{([^}]*)\}')
    vt = block(settings_c, "const clivalue_t valueTable[]")
    for line in vt.splitlines():
        m = rx.search(line)
        if m:
            all_values.add(m.group(1) or names.get(m.group(2), m.group(2)))
    for line, guards in active_lines(vt, off):
        m = rx.search(line)
        if m:
            name = m.group(1) or names.get(m.group(2), m.group(2))
            values[name] = {"type": m.group(3), "config": m.group(4), "args": m.group(5).strip(), "guards": guards}
    return {"commands": commands, "all_commands": all_commands, "features": features,
            "unavailable": unavailable, "tables": tables, "values": values, "all_values": all_values,
            "main": main}


def resolve(token, main):
    """A min/max bound of a setting: a number, a <stdint.h> limit, or a #define found in the tree."""
    token = token.strip()
    limits = {"UINT8_MAX": 255, "UINT16_MAX": 65535, "INT16_MAX": 32767, "INT8_MAX": 127}
    if re.fullmatch(r"-?\d+", token):
        return int(token)
    if token in limits:
        return limits[token]
    for path in main.rglob("*.h"):
        m = re.search(r"#define\s+" + token + r"\s+(\w+)", path.read_text(errors="replace"))
        if m:
            return resolve(m.group(1), main)
    return None


class Cli:
    """The CLI state that matters here: the batch flags and what has been applied in memory."""

    def __init__(self, build):
        self.b = build
        self.batch_active = False
        self.batch_error = False
        self.applied = []
        self.errors = 0
        self.saved = False

    def error(self, cmd, text):
        self.errors += 1
        if self.batch_active:
            self.batch_error = True
        return f"###ERROR IN {cmd}: {text}###"

    def run(self, line):
        line = line.split("#")[0].rstrip()
        if not line.strip():
            return []
        word, _, rest = line.strip().partition(" ")
        rest = rest.lstrip()
        if word not in self.b["commands"]:
            return [self.error("input", "UNKNOWN COMMAND, TRY 'HELP'")]
        handler = getattr(self, "cmd_" + word, None)
        if handler is None:
            return [f"(the command '{word}' exists in this build; this lab does not model it)"]
        return handler(rest)

    def cmd_batch(self, arg):
        if arg.lower().startswith("start"):
            if not self.batch_active:
                self.batch_active, self.batch_error = True, False
            return ["Command batch started"]
        if arg.lower().startswith("end"):
            out = (["###ERROR IN batch: ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING###"]
                   if self.batch_active and self.batch_error else ["Command batch ended"])
            self.batch_active = self.batch_error = False
            return out
        return [self.error("batch", "Invalid option")]

    def cmd_feature(self, arg):
        remove = arg.startswith("-")
        name = arg[1:] if remove else arg
        for feat in self.b["features"]:
            if feat and feat.lower().startswith(name.lower()):
                if feat in self.b["unavailable"]:
                    return ["unavailable"]
                self.applied.append(("feature", ("-" if remove else "") + feat))
                return [("Disabled " if remove else "Enabled ") + feat]
        return [self.error("feature", f"INVALID NAME: {name}")]

    def cmd_set(self, arg):
        if "=" not in arg:
            return ["(set without '=' prints matching settings; not modelled)"]
        name, _, value = arg.partition("=")
        name, value = name.strip(), value.strip()
        var = next((v for k, v in self.b["values"].items() if k.lower() == name.lower()), None)
        if var is None:
            return [self.error("set", f"INVALID NAME: {arg}")]
        ok = True
        if "MODE_LOOKUP" in var["type"] or "MODE_BITSET" in var["type"]:
            table = "TABLE_OFF_ON" if "MODE_BITSET" in var["type"] else var["args"]
            names = self.b["tables"].get(table)
            ok = names is not None and value.upper() in (n.upper() for n in names)
            if ok:
                value = next(n for n in names if n.upper() == value.upper())
        elif var["config"].startswith("minmax"):
            lo, hi = (resolve(t, self.b["main"]) for t in var["args"].split(","))
            ok = lo is not None and hi is not None and lo <= int(value) <= hi
        if not ok:
            return [self.error("set", "INVALID VALUE")]
        self.applied.append(("set", f"{name} = {value}"))
        return [f"{name} set to {value}"]

    def cmd_save(self, _arg):
        if self.batch_active and self.batch_error:
            out = [self.error("save", "ERRORS WERE DETECTED - PLEASE REVIEW BEFORE CONTINUING"),
                   self.error("save", "PLEASE FIX ERRORS THEN 'SAVE'")]
            self.batch_active = self.batch_error = False
            return out
        self.saved = True
        return ["# saving", "Rebooting"]


def guard_note(build, line):
    """Why a line failed: the #if that removed its command or setting from this build."""
    word, _, rest = line.strip().partition(" ")
    if word == "set":
        name = rest.partition("=")[0].strip()
        if name not in build["values"] and name in build["all_values"]:
            return "not in this build"
    elif word not in build["commands"] and word in build["all_commands"]:
        return "command not in this build"
    return ""


def flash_report(src):
    link = Path(src) / "src" / "link"
    sizes = {}
    for mcu in ("f411", "f405"):
        m = re.search(r"FLASH1\s*\(rx\)\s*:.*LENGTH\s*=\s*(\d+)K", (link / f"stm32_flash_{mcu}.ld").read_text())
        sizes[mcu.upper()] = int(m.group(1))
    print(f"FLASH1 from the linker scripts: F411 {sizes['F411']} KB, F405 {sizes['F405']} KB")
    cap = sizes["F411"]
    for size in (450, 470, 490):
        free = cap - size
        if free < 0:
            print(f"  {size} KB on F411: does not fit, the linker reports FLASH1 overflowed by {-free} KB")
            continue
        verdict = "meets" if free >= 0.05 * cap else "misses"
        print(f"  {size} KB on F411: {100 * size / cap:.1f} % of FLASH1, {free} KB free -> "
              f"{verdict} the course guideline (at least 5 % free = {0.05 * cap:.0f} KB)")


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("src", help="root of a Betaflight 4.5.3 source tree (the folder that holds src/main)")
    ap.add_argument("--without", nargs="*", default=["GPS", "LED_STRIP", "SERVOS"],
                    help="build options left out of the new build, as named in Cloud Build (default: %(default)s)")
    ap.add_argument("--diff", help="text file with your own diff lines (default: the ten lines of the lesson)")
    args = ap.parse_args()

    off = set()
    for opt in args.without:
        macro = "USE_" + opt.upper()
        off.add(macro)
        off.update(DEPENDS.get(macro, []))
    build = load_build(args.src, off)
    lines = Path(args.diff).read_text().splitlines() if args.diff else LESSON_DIFF.splitlines()

    print(f"== 1. old diff into a build without {', '.join(args.without) or 'nothing removed'}")
    deps = sorted(m[4:] for m in off - {"USE_" + o.upper() for o in args.without})
    print(f"   also off with them: {', '.join(deps) or '-'}")
    cli = Cli(build)
    for line in lines:
        out = cli.run(line)
        if not out:
            continue
        note = guard_note(build, line) if out[0].startswith("###") else ""
        print(f"{line:<34} -> {out[0]}" + (f"   [{note}]" if note else ""))
        for extra in out[1:]:
            print(f"{'':<34}    {extra}")
        if line.strip().lower() == "save":
            print(f"{'':<34}    saved: {cli.saved}")
    print(f"errors: {cli.errors}, applied in memory: {len(cli.applied)} lines")

    print("\n== 2. flash budget")
    flash_report(args.src)


if __name__ == "__main__":
    sys.exit(main())
