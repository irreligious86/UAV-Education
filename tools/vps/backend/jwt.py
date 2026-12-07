#!/usr/bin/env python3
"""Sign an HS256 JWT for PostgREST: jwt.py SECRET ROLE [SECONDS] [SUB]. Standard library only.

A secret of «-» is read from the environment variable JWT_SECRET instead: a command line is world-readable in
/proc, and this key mints service_role tokens — the whole database with the rules off. Scripts that run more than
once (tools/vps/backend/add-user.sh) use that form; the install scripts still pass it as an argument, once.
"""
import base64, hashlib, hmac, json, os, sys, time
def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=")
secret, role = sys.argv[1], sys.argv[2]
if secret == "-":
    secret = os.environ["JWT_SECRET"]
ttl = int(sys.argv[3]) if len(sys.argv) > 3 else 10 * 365 * 86400
now = int(time.time())
claims = {"role": role, "iss": "uav-education", "iat": now, "exp": now + ttl}
if len(sys.argv) > 4:
    claims.update(sub=sys.argv[4], aud="authenticated")
head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
body = b64(json.dumps(claims, separators=(",", ":")).encode())
sig = b64(hmac.new(secret.encode(), head + b"." + body, hashlib.sha256).digest())
print((head + b"." + body + b"." + sig).decode())
