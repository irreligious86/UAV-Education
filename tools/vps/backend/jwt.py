#!/usr/bin/env python3
"""Sign an HS256 JWT for PostgREST: jwt.py SECRET ROLE [SECONDS] [SUB]. Standard library only."""
import base64, hashlib, hmac, json, sys, time
def b64(x): return base64.urlsafe_b64encode(x).rstrip(b"=")
secret, role = sys.argv[1], sys.argv[2]
ttl = int(sys.argv[3]) if len(sys.argv) > 3 else 10 * 365 * 86400
now = int(time.time())
claims = {"role": role, "iss": "uav-education", "iat": now, "exp": now + ttl}
if len(sys.argv) > 4:
    claims.update(sub=sys.argv[4], aud="authenticated")
head = b64(json.dumps({"alg": "HS256", "typ": "JWT"}, separators=(",", ":")).encode())
body = b64(json.dumps(claims, separators=(",", ":")).encode())
sig = b64(hmac.new(secret.encode(), head + b"." + body, hashlib.sha256).digest())
print((head + b"." + body + b"." + sig).decode())
