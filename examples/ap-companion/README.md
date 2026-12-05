# ap-companion field script

`companion_field.py` is the real-vehicle variant of the lab script in module `ap-companion` (step 2 there runs in SITL
and arms, takes off and lands by itself). The field script never changes the mode, arms, takes off or lands; it refuses
to send anything until the pilot has armed, taken off in Loiter and switched to GUIDED at 5-15 m with the geofence and
`GUID_TIMEOUT` set, then sends 1 m/s north for 3 s and goes silent.

```bash
python3 companion_field.py udpin:0.0.0.0:14650
python -m pytest -q tests
```
