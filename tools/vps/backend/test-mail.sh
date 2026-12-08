#!/usr/bin/env bash
# Why does Auth fail to send mail? Sends one test letter through the same SMTP settings Auth uses and prints the
# mail server's own answer, then the mail errors from the Auth log. The SMTP key is never printed.
# Run on the VPS:  curl -sL https://raw.githubusercontent.com/irreligious86/UAV-Education/main/tools/vps/backend/test-mail.sh | sudo bash -s -- you@example.org
set -euo pipefail
ETC=/etc/uav-backend
[ "$(id -u)" -eq 0 ] || { echo "run with sudo"; exit 1; }
TO="${1:-}"; [ -n "$TO" ] || { echo "usage: test-mail.sh <address to send the test letter to>"; exit 1; }
[ -f $ETC/smtp.env ] || { echo "no $ETC/smtp.env: run set-smtp.sh first"; exit 1; }
echo "== settings (the key is not shown)"
grep -hE '^GOTRUE_SMTP_(HOST|PORT|USER|ADMIN_EMAIL|SENDER_NAME|MAX_FREQUENCY)=' $ETC/smtp.env
echo "key length: $(grep -h '^GOTRUE_SMTP_PASS=' $ETC/smtp.env | cut -d= -f2- | tr -d '\n' | wc -c)"
echo "== sending a test letter to $TO"
python3 - "$TO" <<'P' || true
import smtplib, sys, email.message, email.utils
env = dict(l.split("=", 1) for l in open("/etc/uav-backend/smtp.env").read().splitlines() if "=" in l and not l.startswith("#"))
to = sys.argv[1]; frm = env.get("GOTRUE_SMTP_ADMIN_EMAIL", "")
m = email.message.EmailMessage()
m["From"] = email.utils.formataddr((env.get("GOTRUE_SMTP_SENDER_NAME", ""), frm)); m["To"] = to
m["Subject"] = "UAV Education: SMTP test"; m["Date"] = email.utils.formatdate(); m["Message-ID"] = email.utils.make_msgid(domain=frm.split("@")[-1])
m.set_content("This is a test letter sent by tools/vps/backend/test-mail.sh.")
step = "connect"
try:
    s = smtplib.SMTP(env["GOTRUE_SMTP_HOST"], int(env["GOTRUE_SMTP_PORT"]), timeout=25)
    step = "starttls"; s.starttls()
    step = "login"; s.login(env["GOTRUE_SMTP_USER"], env["GOTRUE_SMTP_PASS"])
    step = "send"; refused = s.send_message(m)
    print("ACCEPTED by the mail server" + (f", but refused for: {refused}" if refused else "") + f" (from {frm} to {to})")
    print("If the letter does not arrive: look in spam, then in Brevo -> Transactional -> Logs for this address.")
    s.quit()
except smtplib.SMTPResponseException as e:
    msg = e.smtp_error.decode("utf-8", "replace") if isinstance(e.smtp_error, bytes) else str(e.smtp_error)
    print(f"FAILED at step '{step}': {e.smtp_code} {msg}")
except smtplib.SMTPRecipientsRefused as e:
    print(f"FAILED at step '{step}': recipient refused: " + "; ".join(f"{k}: {v[0]} {v[1].decode('utf-8','replace')}" for k, v in e.recipients.items()))
except Exception as e:
    print(f"FAILED at step '{step}': {type(e).__name__}: {e}")
P
echo "== mail errors in the Auth log (last 24 h)"
journalctl -u uav-auth --since '-24h' --no-pager 2>/dev/null | grep -iE 'smtp|mail|sending' | grep -viE 'GOTRUE_SMTP_PASS' | tail -8 | cut -c1-400 || true
echo "== sender domain records"
for r in "TXT voron-cloud.uk" "TXT _dmarc.voron-cloud.uk" "TXT mail._domainkey.voron-cloud.uk" "CNAME brevo1._domainkey.voron-cloud.uk" "CNAME brevo2._domainkey.voron-cloud.uk"; do
  set -- $r; printf '%s %s: ' "$1" "$2"; (command -v dig >/dev/null && dig +short "$1" "$2" | tr '\n' ' ') || (command -v host >/dev/null && host -t "$1" "$2" | tr '\n' ' ') || printf 'no dig/host'; echo
done
