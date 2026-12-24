# Store-and-forward spool lab

The lab of the course module `comp-resilient-linux`: a spool on disk that delivers logs and telemetry to the ground
after a link loss and a power cut. Records carry a length, a CRC32 and the identity (boot, seq); the boot number is
bumped and saved atomically (temporary file, `fsync`, `rename`, `fsync` of the directory) at every start, so a
sequence number lost in a power cut is never reused. Recovery reads every whole record and cuts a torn tail.

```bash
python3 examples/store-forward/spool.py simulate                          # no network, prints the report
python3 examples/store-forward/spool.py ground --listen 0.0.0.0:14600    # on the laptop
python3 examples/store-forward/spool.py air --spool /data/spool --ground <laptop IP>:14600   # on the Pi
```

Standard library only, Python 3.9+. The simulation output is saved in `spool_output.txt`; a re-run must match it
byte for byte. Its three runs: a 120 s outage, the same outage with a 5 s power cut, and the same with a spool
that is too small.
