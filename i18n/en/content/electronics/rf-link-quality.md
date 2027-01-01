---
id: rf-link-quality
title: "Radio link quality: interference, harmonics, SWR and the settings that matter"
level: L2
readingTime: 45 min
firmware: any firmware · sensitivity and Dynamic Power — ExpressLRS 4.1 docs · VTX settings — Betaflight 2025.12
status: published
added: 2026-12-17
tags:
  - interference
  - harmonics
  - intermodulation
  - SWR
  - ExpressLRS
  - VTX
related:
  - rf-antennas
  - rf-link-budget
  - link-elrs
  - link-vtx
  - link-digital-video
  - el-emi
next:
  - el-wiring
---

## summary
The link budget says how far the link should reach in clean air. This module is about everything that makes the real link worse than the budget: a mismatched antenna, a neighbour on the next channel, your own VTX whose harmonic lands on the control receiver, two transmitters that together create a third frequency nobody transmits on, a receiver deafened by a strong signal next to it, and noise from your own electronics. One place, in the order you debug it: symptom → mechanism → how to calculate it → how to measure it → what to change in ExpressLRS, analog and digital video. On the page there are two offline calculators: SWR and harmonics/intermodulation, plus a list of online tools for cross-checking.

## theory
### Five ways a link gets worse than the budget
A link has a fixed budget (`rf-link-budget`):
- transmitter power
- antenna gains
- path loss
- receiver sensitivity
Everything in this module takes decibels out of that budget in one of five ways:

1. **Power does not leave the antenna:** mismatch (high SWR), a damaged cable or connector, a wrong antenna for the band. A stronger transmitter partly compensates this loss, and it also helps against way 5, because more signal stands above a raised noise floor.
2. **Someone else is on your channel or next to it:** co-channel and adjacent-channel interference from other pilots, Wi-Fi, other services.
3. **"Phantom" signals:** products that appear at frequencies where nobody transmits on purpose: harmonics n·f, intermodulation p·f₁ ± q·f₂, the image frequency of a superheterodyne receiver.
4. **The receiver is deafened:** blocking and desensitisation by a strong signal outside its channel, usually a transmitter on the same aircraft.
5. **The noise floor rises:** broadband noise from your own electronics (switching regulators, ESCs, USB 3.0, camera and computer clocks) adds to the thermal noise kTB.

Ways 2–5 do not show up in RSSI the way a weak signal does. ExpressLRS says it directly: interference "is seen as a drop in LQI well before the sensitivity limit". If LQ drops at a range where RSSI is still far above the sensitivity of your mode, look for interference, not for a weak transmitter. The same document notes that doubling power "might only add 10% to the usable range" when interference is the limit. Against other people's signals (way 2) more power buys little, and turning up a transmitter on your own aircraft makes ways 3 and 4 worse, because it is the source.

{{lesson:rf-link-budget|The budget itself: dBm, FSPL, sensitivity per mode and the margin this module spends.}}

### SWR in numbers
SWR (VSWR) describes how much of the forward wave the antenna sends back. The conversions are pure arithmetic, from the reflection coefficient Γ:

- Γ = (VSWR − 1) / (VSWR + 1), reflected share of power = Γ²
- return loss RL = −20·lg Γ dB (what a NanoVNA shows as S11, with the sign flipped)
- mismatch loss ML = −10·lg(1 − Γ²) dB, the power that does not reach the antenna

| VSWR | Γ | Reflected | Return loss | Mismatch loss | Reflected at 600 mW |
|---|---|---|---|---|---|
| 1.2 | 0.091 | 0.8 % | 20.8 dB | 0.04 dB | 5 mW |
| 1.5 | 0.200 | 4.0 % | 14.0 dB | 0.18 dB | 24 mW |
| 2.0 | 0.333 | 11.1 % | 9.5 dB | 0.51 dB | 67 mW |
| 3.0 | 0.500 | 25 % | 6.0 dB | 1.25 dB | 150 mW |
| 5.0 | 0.667 | 44 % | 3.5 dB | 2.55 dB | 267 mW |

The table shows two things. First, an SWR of 2 costs only half a decibel of range budget; SWR alone rarely explains a link that is 10 dB worse than calculated. Second, the reflected power goes back into the transmitter's output stage. At 600 mW and SWR 3, up to ~150 mW returns to the output stage of a small VTX, which already loses output power as it heats up (TBS Unify Pro manual). That is why the course keeps the guideline SWR ≤ 1.5 on your channel (`rf-antennas`): not for range, but for the health of the transmitter and as a margin for the antenna getting bent or moved closer to carbon.

**Safety: never power a VTX or an RC transmitter module without an antenna or a dummy load.** With no load, nearly all the power reflects back into the output stage. VTX manuals say this directly: "You must connect the antenna before powering on the unit!" (XILO Stax), "Before powering up, please ensure the antenna has been installed correctly to the VTX RF output" (Rush Tank). Swap antennas only with the transmitter off.

**A long cable flatters the antenna.** The reflected wave passes the cable twice, so the measured return loss equals the antenna's own return loss plus twice the cable loss. A bad antenna behind 2 dB of thin coax shows 4 dB better return loss than it has. Calibrate the NanoVNA at the end of the cable you will use (SOL calibration, `rf-antennas`) and remember that a lossy pigtail hides mismatch instead of curing it.

{{widget:vswr-calc}}

### Co-channel and adjacent-channel interference
The simplest interference is another transmitter in your passband. For analog 5.8 GHz video the course figures are: a channel occupies ~20–27 MHz, so channels closer than ~37 MHz interfere noticeably (course guideline), and a field with 4–6 pilots uses a spacing of ≥ 37–40 MHz (`link-vtx`). Digital systems occupy 10–60 MHz depending on the system and mode (DJI O4 up to 60 MHz with Goggles 3/N3), so a wide digital channel takes the room of two or three analog ones. A 2.4 GHz control link shares its band with Wi-Fi and Bluetooth; ExpressLRS handles that by frequency hopping (FHSS over 80 channels in the ISM2G4 domain, `link-elrs`), which spreads the damage but does not remove it: a busy band shows up as lower LQ.

What helps here is organisation, not hardware: a channel table at the field agreed before anyone powers up, pit mode or minimum power on the ground, and pilots spread across the field (`ops-field`).

### "Phantom" interference: harmonics, intermodulation, the image channel
These are the hardest to find, because the interfering frequency is not in anyone's channel list. All three are predictable with arithmetic, and that is what the calculator below does.

**Harmonics.** Every real transmitter radiates a little at 2f, 3f and so on. Its output filter attenuates them, but a powerful VTX near a sensitive receiver on the same frame needs only a small leak. The classic case in FPV: a 1.2 GHz VTX and a 2.4 GHz control receiver. Twice 1200–1241.75 MHz is 2400–2483.5 MHz, the whole 2.4 GHz ISM band. That is why Oscar Liang's 1.2 GHz guide notes that 433 or 900 MHz control links are commonly used with 1.2 GHz video instead of 2.4 GHz, and why low-pass filters for 1.2 GHz VTXs exist, fitted between the VTX and its antenna against the 2.4 GHz harmonic: one example is specified with under 0.7 dB insertion loss at 1300 MHz and more than 35 dB attenuation at 2.4 GHz, with no figure for other frequencies (Unmanned Tech, 12LPF). Another case: ExpressLRS on EU433 (433.1–434.45 MHz) has its 2nd harmonic at 866.2–868.9 MHz, inside the EU868 grid (863.275–869.575 MHz, `link-elrs`); any other 433 MHz transmitter, such as a telemetry radio, does the same, so check its own band.

A harmonic also has n times the bandwidth: the 2nd harmonic of a 20 MHz wide signal is 40 MHz wide. A narrow victim can be hit by a harmonic whose centre is outside it.

**Intermodulation (IMD).** When two signals f₁ and f₂ meet a nonlinearity (an output stage, a receiver's input amplifier, a corroded connector), new frequencies appear at p·f₁ ± q·f₂. The sum |p| + |q| is the order:

- 2nd order: f₁ + f₂ and |f₁ − f₂|, usually far from both signals
- 3rd order: 2f₁ − f₂ and 2f₂ − f₁, one pair spacing away from the pair; the most dangerous because they land next to the signals themselves
- 5th order: 3f₁ − 2f₂ and 3f₂ − 2f₁, two spacings away, weaker

Odd-order products are the ones that "fall within the vicinity of the original frequency components" (Wikipedia, Intermodulation). On an evenly spaced channel grid, 3rd-order products land exactly on other channels of the grid: on Raceband, 2·R3 − R1 = 2·5732 − 5658 = 5806 MHz = R5 (`link-vtx`). On a 7″ long-range build the pair is your own VTX and your own control link. With a 1240 MHz VTX and ExpressLRS on FCC915 (903.5–926.9 MHz), 2·1240 − (903.5…926.9) = 1553.1–1576.5 MHz: that covers GPS L1 at 1575.42 MHz, the weakest signal on board (≈ −130 dBm, `bf-gps-setup`).

A nonlinearity does not have to be an active device. **Passive intermodulation (PIM)** arises at loose or corroded connectors, junctions of dissimilar metals and ferromagnetic materials (Wikipedia, Intermodulation). A rusty frame bolt near two transmitting antennas can become a mixer. If an IMD product appears and disappears when you touch a connector or flex the frame, suspect PIM. Do that test at low power, and never loosen or disconnect an antenna connector while the transmitter is on.

**The image channel.** A superheterodyne receiver mixes the incoming signal with a local oscillator and filters the intermediate frequency (IF). A signal offset from the wanted one by twice the IF produces the same IF and passes through: f_image = f_rx + 2·IF when the oscillator is above the signal, f_rx − 2·IF when it is below (Wikipedia, Image frequency). Whether this matters depends on the receiver chip, its IF and its image rejection, so the calculator takes the IF from the datasheet of your receiver and does not assume one.

**What the calculator can and cannot tell you.** It tells you *where* a product falls, not *how strong* it is. The level depends on the transmitter's output filter, the power, the distance between antennas and the victim's rejection. Treat a hit as a reason to measure (with the VTX on and off, below), not as a verdict. A clean result is stronger evidence: if no product lands on a victim, that mechanism is ruled out.

{{widget:rf-harmonics}}

### Blocking and desensitisation
A receiver's front end has a limited dynamic range. A strong signal outside the channel, too far away to pass the channel filter, can still drive the input amplifier into compression. The wanted signal then gets smaller, and the receiver hears a weak transmitter worse even though nothing is on its frequency: that is desensitisation ("desense"). In the extreme it stops receiving at all: blocking. The typical source is a transmitter on the same frame, a few centimetres from the receiving antenna: a 1 W VTX next to the GNSS module, a 2.4 GHz Wi-Fi companion next to the ELRS receiver.

The signature in the logs: LQ or satellite count drop when the onboard transmitter is on or turned up, with no product of the calculator landing on the victim. Distance is the main remedy. Far from the antennas, in free space, each doubling of the distance takes about 6 dB off the coupling (`rf-link-budget`), but that needs several wavelengths, and a 7″ frame never gives that at these bands (a wavelength is ≈ 33 cm at 900 MHz and ≈ 24 cm at 1.24 GHz): antenna orientation and the frame in between matter as much, so measure instead of calculating. A filter in front of the victim (a band-pass filter or a GNSS module with a SAW filter) helps when there is no room to separate the antennas. The same signature has one more cause: a transmitter's own wideband noise, spurious outputs and phase noise spill a little power far outside its channel, and a few centimetres away that is enough to land in the victim's channel. No calculator predicts it; the off/on test and distance deal with it.

### Your own noise: raising the floor
Thermal noise sets the floor: N = −174 + 10·lg B dBm for bandwidth B in Hz (`rf-link-budget`). Onboard electronics add broadband noise on top. The sources are the ones covered in `el-emi`: switching regulators and ESCs with fast edges, and digital buses. One documented example is USB 3.0: Intel's white paper describes "radio frequency interference to wireless devices operating in the 2.4 GHz ISM band" from USB 3.0 devices and cables. A USB 3.0 camera or SSD on a companion computer is a noise source right next to a 2.4 GHz receiver.

The same formula also explains a setting in digital video: narrowing the channel lowers the noise in the receiver. Halving the bandwidth lowers the noise power by 10·lg 2 ≈ 3 dB, 40 → 10 MHz by 6 dB. That is the physical basis of the range modes in digital systems: a narrower channel buys sensitivity at the cost of bitrate.

### Settings that matter: ExpressLRS
Values from the ExpressLRS Signal Health page; Dynamic Power behaviour from the ExpressLRS 4.1 source (`rf-link-budget`). See `link-elrs` for the full setup.

| What | Why | What to set |
|---|---|---|
| Packet rate | Lower rates have better sensitivity. 2.4 GHz: 50 Hz −115, 150 Hz −112, 250 Hz −108, 500 Hz −105 dBm. 900 MHz: 25 Hz −123, 50 Hz −120, 100 Hz −117, 200 Hz −112, 250 Hz −111 dBm (250 Hz on 900 MHz needs LR1121 hardware, `link-elrs`) | The lowest rate that still meets your latency needs; long range does not need 500 Hz |
| RSSI warning | ExpressLRS recommends a warning 5–10 dBm above the sensitivity limit | Sensitivity + 10 dB, the course guideline (`rf-link-budget`) |
| Main indicator | Interference shows in LQ before RSSI reaches the limit | Put LQ on the OSD and a voice warning on the radio, not only RSSI |
| Dynamic Power | Raises power when the link degrades (SNR, RSSI or LQ falls) and lowers it when there is margin; reduces your own interference to other systems on board and nearby | On, with the maximum within your EIRP limit (`f-regulations`) |
| Regulatory domain | The band must match the law and the hardware: FCC915 903.5–926.9, EU868 863.275–869.575, ISM2G4 2400.4–2479.4 MHz (`link-elrs`) | The domain of your country; check its harmonics and IMD against the onboard VTX in the calculator |
| RSSI in Betaflight | ExpressLRS sends RSSI and LQ in its CRSF telemetry and asks for the other RSSI sources in Betaflight to be off, so the OSD shows the link's own values | RSSI Channel: Disabled, RSSI_ADC feature off |
| Antennas | Two receiver antennas at 90° to each other (`rf-antennas`), away from carbon, the VTX antenna and the power wires | Measure LQ while turning the aircraft on the ground |

ExpressLRS also asks for low-power modes during 868/915 MHz races, where many transmitters share a narrow band: one more case of "less power, less interference".

### Settings that matter: analog video
| What | Why | What to set |
|---|---|---|
| Channel plan | Neighbouring channels overlap; 3rd-order products of two pilots land on the third | ≥ 37 MHz spacing, the field's channel table, IMD of all pairs checked in the calculator |
| Power | Power beyond the budget brings heat and interference, not range. "Improving the antenna gain on the receiver end is better than increasing the output power" (TBS Unify Pro manual) | The minimum that gives a clean picture at the far point of the route, within your EIRP limit (`link-vtx`) |
| Pit mode and power on the ground | A VTX at full power on the ground jams pilots in the air and overheats | Pit mode on the ground; `vtx_low_power_disarm = ON` at a shared field, `UNTIL_FIRST_ARM` when flying alone (`link-vtx`) |
| Heat | VTXs reduce output power as they heat up; at 500/800 mW TBS recommends starting to fly within 1 minute | Airflow over the VTX; no long sessions at full power on the bench |
| Antennas and polarisation | RHCP against LHCP costs 15–20 dB; a high SWR heats the VTX (`rf-antennas`) | Same polarisation on both ends, SWR ≤ 1.5 on your channel |
| Ground receiver | A diversity receiver is not a substitute for pointing: "Do not use diversity video receivers as a replacement for pointing your antennas" (TBS) | A directional antenna pointed at the aircraft for range, an omni for close flying |
| 1.2 GHz video | 2nd harmonic in 2.4 GHz; most channels sit in the GNSS RNSS band 1215–1300 MHz (GPS L2 1227.6, GLONASS L2 around 1246, Galileo E6 1278.75 MHz), which matters for a multi-band GNSS receiver | Control link on 433/900 MHz, a low-pass filter between the VTX and its antenna against the 2.4 GHz harmonic, the channel checked against GNSS in the calculator |

### Settings that matter: digital video
| What | Why | What to set |
|---|---|---|
| Channel width | A narrower channel has a lower noise floor (−3 dB per halving of bandwidth) and leaves room for neighbours, at the cost of bitrate | Wide for close, high-quality flying alone; narrow for range or a crowded field |
| Channel at a shared field | A 40–60 MHz channel covers two or three analog channels (`link-vtx`) | Enter the digital channel into the field table with its full width; mixed analog and digital fields need the same planning |
| Power | Same rule as analog: the minimum that works, within your EIRP limit | Lower power on the ground and in groups |
| Neighbours on board | The video transmitter is the strongest transmitter on the aircraft | Check its harmonics and IMD with your control link and GNSS in the calculator; separate antennas |

The system-specific menus, modes and figures are in `link-digital-video`.

### Online tools for cross-checking
The offline calculators on this page cover the common cases. For a second opinion and for cases they do not cover:

- [FPV Frequency Analyzer](https://irreligious86.github.io/FPV-Frequency-calc/): interference between FPV video channels at a field
- [everythingRF VSWR calculator](https://www.everythingrf.com/rf-calculators/vswr-calculator): VSWR, return loss, mismatch loss
- [everythingRF Mixer Spur calculator](https://www.everythingrf.com/rf-calculators/mixer-spur-calculator): spurs of a mixer, for receiver and image questions
- [everythingRF Fresnel zone calculator](https://everythingrf.com/rf-calculators/fresnel-zone-calculator): how high the path must be above obstacles
- [RF Wireless World harmonics calculator](https://www.rfwireless-world.com/calculators/rf-harmonics-calculator): harmonics of a single frequency
- [RF Wireless World intermodulation calculator](https://rfwireless-world.com/calculators/rf-intermodulation-calculator): IMD products of two tones
- [Marki Microwave IP3 calculator](https://markimicrowave.com/technical-resources/tools/ip3-intermodulation-calculator/): how strong 3rd-order products are, from the input power and IP3 of a device

The first two kinds of question, *where* a product falls, give the same answer in any calculator, because it is arithmetic. The last one, *how strong*, needs data from the datasheet; that is why the course calculator stops at "where".

### Worked example: a 7″ long-range build
The aircraft: an analog VTX at 1240 MHz, ExpressLRS on FCC915 (903.5–926.9 MHz), a GPS module on L1. Symptom: the satellite count drops when the VTX powers up at flight power; the control link is fine.

1. **Harmonics:** 2·1240 = 2480 MHz, inside 2.4 GHz ISM. With a 900 MHz control link nothing on board receives there, so no victim. 2× ELRS = 1807–1853.8 MHz, 3× = 2710.5–2780.7 MHz: clear of GNSS and video. The VTX itself, 1230–1250 MHz with its 20 MHz width, sits on GLONASS L2 (FDMA carriers 1242.94–1248.63 MHz): that matters for a multi-band receiver, not for this L1-only module.
2. **Intermodulation:** 2·1240 − (903.5…926.9) = 1553.1–1576.5 MHz: on GPS L1 (1575.42 MHz). That fits the symptom.
3. **Measurement:** VTX off, then on at flight power, props off, outdoors: with the VTX on, the C/N0 of all satellites falls, then the satellite count drops and HDOP rises (`el-emi` describes the same test for other sources). The hit is confirmed.
4. **Options:** move the VTX. At 1280 MHz the product moves to 1633.1–1656.5 MHz, clear of L1, and 2·1280 = 2560 MHz is above ISM. But 1280 MHz is inside the RNSS band 1215–1300 MHz next to Galileo E6 (1278.75 MHz): it matters for a multi-band GNSS receiver that uses that band, not for an L1-only module. A product made in the VTX's output stage can be filtered only at the VTX, and the 1.2 GHz filter cited above is specified only at 2.4 GHz; the same product can also arise in the GNSS module's own input amplifier, which receives both the VTX and the ELRS signal, and then only a SAW or band-pass filter in front of the GNSS helps. So the channel choice and the distance between antennas come first, filters last (Oscar Liang calls them a last resort). Also check that the 1280 MHz channel is permitted where you fly (`f-regulations`).
5. **Result:** VTX at 1280 MHz, GPS moved further from the VTX antenna, measurement repeated: the satellite count and C/N0 with the VTX on are the same as with it off.

### Place in the system
- **Receives:** the link budget and the sensitivity per mode (`rf-link-budget`, `link-elrs`); antennas, polarisation and SWR measurement (`rf-antennas`); the VTX channel grid and field planning (`link-vtx`, `ops-field`); onboard noise sources (`el-emi`); the frequencies of GNSS (`bf-gps-setup`).
- **Provides:** a frequency plan of the aircraft with its products checked; ExpressLRS and video settings chosen for quality, not maximum power; a bench test that separates interference from a weak signal; inputs to the troubleshooting trees (`diag-troubleshooting`).
- **If you get this wrong:** the VTX's own product sits on GPS L1, and the aircraft loses its position at the moment it switches to flight power; a 1.2 GHz VTX next to a 2.4 GHz receiver causes a failsafe at short range with good RSSI; more power is added to "fix" interference, and the link gets worse while the VTX overheats.

## practice
> **Lab card**
> - **Goal:** build the frequency plan of your aircraft, find which harmonics and intermodulation products can land on its receivers, and confirm or rule them out with a bench test and an SWR measurement
> - **Equipment and software:** your aircraft with props off; the radio with ExpressLRS telemetry (LQ, RSSI); goggles or a video receiver; a GNSS module that shows satellites and HDOP in the configurator or OSD, and C/N0 per satellite (configurator GPS tab or u-center, `el-emi`); the calculators on this page; a NanoVNA or another antenna analyser if you have one
> - **Input data:** the frequencies and bandwidths of every transmitter on and near the aircraft (VTX channel, ELRS domain, Wi-Fi of a companion, telemetry radio), the bands of every receiver (control, video, GNSS)
> - **Steps:** 1 — inventory table; 2 — calculator: products and hits; 3 — bench test with each onboard transmitter off and on; 4 — SWR of each antenna on its channel; 5 — the change and a repeated test; 6 — field check
> - **Expected result:** a frequency plan table; a list of products that hit receivers; an "off / on" table for LQ, RSSI, satellites, C/N0 and HDOP; SWR per antenna; the change made and the second measurement
> - **Pass criteria:** every onboard transmitter and receiver is in the table with its band; every hit from the calculator is either confirmed by the bench test or ruled out by it; SWR ≤ 1.5 on the channel (course guideline) or a documented reason; with all transmitters at flight power, LQ on the bench stays at 100 %, the satellite count drops by fewer than 2 and the average C/N0 by less than 3 dB (the `el-emi` threshold)
> - **Typical errors:** the 2nd harmonic counted with the fundamental's bandwidth instead of n times it; IMD counted only for f₁ and f₂ at their centre frequencies, while ELRS hops over its whole band; the bench test done indoors, where GNSS has no satellites to lose; antennas swapped with the VTX powered
> - **Safety:** props off for all bench tests; never power a VTX or a transmitter module without an antenna or a dummy load, swap antennas only with power off; on the bench, the VTX at flight power only for short runs and with airflow; video power within your EIRP limit and on a channel that is free at the field; do not arm during the bench test, and disconnect the battery and the USB cable at once on smoke, a burning smell, a VTX too hot to keep a finger on, or video or LQ collapsing; after any soldering, a 5 V→GND short check, then first power through a smoke stopper or a current-limited supply with the antenna or a dummy load connected (`el-bench-power`); in the field, failsafe checked before take-off, people outside 15 m for a 5″ and 30 m for a 7″ or larger (X8 included) at arming, take-off and landing, and land at once on the first LQ or RSSI warning, any failsafe, a GNSS loss or video breakup

### Step 1. Inventory
Make a table: every transmitter (name, band or channel from–to in MHz, bandwidth, power) and every receiver (name, band from–to). Include what is not obvious:
- a Wi-Fi companion computer
- an ELRS backpack
- a telemetry radio
- a second video system
For ELRS, use the band of your regulatory domain, not one frequency: it hops over the whole band.

### Step 2. Calculator
Enter the transmitters into the harmonics and intermodulation calculator above (or start from a scenario and edit it), tick your receivers, set harmonics up to 3·f and IMD order 3. Record every product that lands on a receiver. Then set order 5 and note what is added. If your video receiver is a superheterodyne and you know its IF from the datasheet, enter it in the image section.

### Step 3. Bench test: off and on
Outdoors with a clear sky, props off, the aircraft on a stand at about 1 m. Do not arm at any point of the bench test: the props are off, but motors on a battery still stay disarmed. Disconnect the battery and the USB cable at once on smoke, a burning smell, a VTX too hot to keep a finger on, or video or LQ collapsing while a transmitter is on. Measure with every onboard transmitter in turn off and on at flight power:

1. The baseline: VTX off (or in pit mode), the GNSS module with a fix for at least 5 minutes. Record satellites, HDOP and the average C/N0 of the visible satellites. Place the radio at 10–20 m and record LQ and RSSI.
2. VTX on at flight power, 1 minute: record the same values. Then the companion's Wi-Fi, the telemetry radio, and so on, one at a time.
3. Turn the aircraft 90° and 180° with the VTX on and repeat the LQ reading.

A drop that follows the transmitter and matches a calculator hit confirms the hit. A drop with no hit points to blocking, the transmitter's own wideband noise or onboard noise (move the antennas apart, `el-emi`). No drop rules the mechanism out at that distance; in flight the far end of the link is weaker, so a small drop on the bench can become a dropout at range.

### Step 4. SWR
For each antenna, with the NanoVNA calibrated at the end of the cable (`rf-antennas`): record the frequency of the SWR minimum and the SWR on your channel. For the VTX antenna, enter the SWR in the SWR calculator above with your VTX power and record how many milliwatts return to the VTX.

### Step 5. The change and the second measurement
For each confirmed problem, pick one change:
- another channel or domain
- more distance between antennas
- a filter
- lower power
Make one change at a time and repeat step 3. Record "before / after". If the change means soldering (moving the GPS module, fitting an in-line filter), first check 5 V→GND for a short, then power up the first time through a smoke stopper or a current-limited supply (`el-bench-power`), with the antenna or a dummy load already connected.

### Step 6. Field check
A short flight within visual line of sight with the same settings: LQ and RSSI on the OSD, the GNSS satellite count, the video with no new dropouts at the far point of the usual route. Before take-off, check the failsafe (`link-elrs`, `bf-failsafe`). People stay outside 15 m for a 5″ and 30 m for a 7″ or larger (X8 included) at arming, take-off and landing. Land at once on the first LQ or RSSI warning, on any failsafe (if a return is already flying, first take control back as in the recovery reflex of `diag-troubleshooting`), on a GNSS loss (satellites below the arming threshold or a GPS Rescue warning) and on video breakup; if the VTX was hot after the bench runs, let it cool before you fly.

Self-check: the lab is done when the frequency plan lists every onboard transmitter and receiver with its band, the calculator's hits are each confirmed or ruled out by the off/on table, each antenna has an SWR value on its channel, and the second measurement after the change shows LQ at 100 % on the bench, fewer than 2 satellites lost and the average C/N0 down by less than 3 dB with all transmitters at flight power. For the worked example (the "7″" scenario button: VTX 1240 MHz, ELRS FCC915), the calculator must show the 3rd-order product with centres 1553.1–1576.5 MHz (occupied ≈ 1532.9–1596.8 MHz) on GNSS L1, the VTX's own frequency 1230–1250 MHz in the lower GNSS band 1164–1300 MHz (on GLONASS L2), and the 2nd harmonic of the VTX with centre 2480 MHz (occupied 2460–2500 MHz) with no victim while the control link is on 900 MHz.

**Reference answer for self-check.** With the worked example's inputs: the 2f₁ − f₂ product of the VTX and ELRS has centres 1553.1–1576.5 MHz, occupies ≈ 1532.9–1596.8 MHz and hits the GNSS L1 band; the VTX's own 1230–1250 MHz lands in the lower GNSS band 1164–1300 MHz, on GLONASS L2, a problem only for a multi-band receiver; the VTX's 2nd harmonic is 2480 MHz (40 MHz wide), inside ISM 2.4 GHz, which matters only if a 2.4 GHz receiver is on board; moving the VTX to 1280 MHz moves the product to 1633.1–1656.5 MHz. In the SWR calculator, SWR 2 at 600 mW returns 67 mW and costs 0.51 dB. Common wrong results:
1. the IMD product computed from one ELRS frequency and the VTX centre (for example 915 and 1240 MHz) gives a single point at 1565 MHz: it ignores both the hop range of ELRS and the product's own width (≈ 40.5 MHz), and misses that it reaches L1
2. the harmonic at 2480 MHz counted 20 MHz wide instead of 40
3. the bench test done indoors: the GNSS shows no satellites in both cases, and the test "passes" without proving anything
4. SWR measured through a long thin cable without calibrating at its end: the antenna looks better than it is.

## diagnostics
- **Symptom:** LQ drops at a range where RSSI is still 15–20 dB above the sensitivity of the mode
  - Possible cause: interference, not a weak signal: a neighbour in the band, an onboard product or noise.
  - What to do: compare LQ with the onboard transmitters off and on (step 3); check the calculator; lower the packet rate only after ruling out interference.
- **Symptom:** the GPS loses satellites when the VTX switches from pit mode to flight power
  - Possible cause: an intermodulation product or harmonic on L1, or blocking of the GNSS front end by the VTX.
  - What to do: check the VTX channel against GNSS in the calculator; move the channel or the GPS module; separate the antennas.
- **Symptom:** a failsafe at short range with a 1.2 GHz VTX and a 2.4 GHz control link
  - Possible cause: the VTX's 2nd harmonic lands in 2400–2483.5 MHz.
  - What to do: a 433/900 MHz control link, or a low-pass filter between the VTX and its antenna, plus antenna separation.
- **Symptom:** the third pilot gets a striped picture although every channel is ≥ 37 MHz from the others
  - Possible cause: a 3rd-order product of two other pilots on their channel.
  - What to do: check all pairs in the calculator or in the FPV Frequency Analyzer; lower power; spread pilots across the field.
- **Symptom:** the VTX runs hot and the picture degrades after a few minutes on the bench
  - Possible cause: high SWR (damaged antenna or connector) and no airflow; the VTX reduces power as it heats up.
  - What to do: measure SWR; replace the antenna; pit mode on the bench.
- **Symptom:** an interference product comes and goes when you touch a connector or flex the frame
  - Possible cause: passive intermodulation at a loose or corroded connector or metal joint.
  - What to do: with the transmitter off, clean and tighten the connectors, replace corroded hardware near the antennas.
- **Symptom:** the 2.4 GHz link is noticeably worse after adding a USB 3.0 camera or SSD to the companion computer
  - Possible cause: broadband noise from USB 3.0 in the 2.4 GHz band.
  - What to do: move the 2.4 GHz antennas away from the USB 3.0 device and cable, use a shielded cable, or a USB 2.0 mode where the device allows it.
- **Symptom:** more transmitter power does not improve the range
  - Possible cause: the limit is interference, not the budget.
  - What to do: find the source (steps 2–3); improve the receiving antenna, not the transmitter.

## references
- ExpressLRS — Signal Health (sensitivity per mode, LQ and interference, Dynamic Power thresholds, RSSI in Betaflight) | https://www.expresslrs.org/info/signal-health/ | primary | A
- Betaflight — VTX setup (band and channel tables, pit mode) | https://betaflight.com/docs/wiki/guides/current/VTX | primary | A
- ESA Navipedia — GLONASS signal plan (L2 FDMA carriers 1246 MHz + k·0.4375 MHz, k = −7…+6) | https://gssc.esa.int/navipedia/index.php/GLONASS_Signal_Plan | primary | A
- GPS.gov — new civil signals (L2C 1227 MHz, L5 1176 MHz, L1C 1575 MHz) | https://gps.gov/systems/gps/modernization/civilsignals | primary | A
- ESA — Galileo navigation signals and frequencies (1575.42 MHz, 1278.75 MHz) | https://www.esa.int/Applications/Satellite_navigation/Galileo/Galileo_navigation_signals_and_frequencies | primary | A
- Inside GNSS — RNSS and the ITU Radio Regulations (RNSS bands 1164–1215, 1215–1300, 1559–1610 MHz) | https://insidegnss.com/rnss-and-the-itu-radio-regulations/ | secondary | B
- Rohde & Schwarz — VSWR and reflected power | https://www.rohde-schwarz.com/uk/_258140.html | primary | A
- Intel — USB 3.0 radio frequency interference impact on 2.4 GHz wireless devices (white paper) | https://www.intel.com/content/www/us/en/content-details/841692/usb-3-0-radio-frequency-interference-impact-on-2-4-ghz-wireless-devices-white-paper.html | primary | A
- TBS Unify Pro 5G8 — manual (pit mode, heating and output power, receiver antenna gain, diversity) | https://www.team-blacksheep.com/media/files/tbs-unify-pro-5g8-manual.pdf | primary | A
- XILO Stax — user manual (connect the antenna before powering on) | https://manuals.online/xilo/transmitter/stax/user-manual/1if5h | secondary | B
- RushFPV Tank — VTX manual (antenna installed before powering up) | https://cdn.shopify.com/s/files/1/1398/1849/files/Rush_Tank_VTx_Manual.pdf | primary | A
- Intermodulation — Wikipedia (orders, odd-order products, passive intermodulation) | https://en.wikipedia.org/wiki/Intermodulation | secondary | B
- Image frequency — Wikipedia | https://en.wikipedia.org/wiki/Image_frequency | secondary | B
- Oscar Liang — 1.2–1.3 GHz FPV video system guide (channels 1080–1360 MHz, 2.4 GHz control link conflict, GPS, filters as a last resort) | https://oscarliang.com/1-2ghz-fpv-guide/ | secondary | B
- Unmanned Tech — 1.2 GHz FPV VTX low-pass filter 12LPF (< 0.7 dB at 1300 MHz, > 35 dB at 2.4 GHz, up to 8 W) | https://www.unmannedtechshop.co.uk/products/1-2ghz-fpv-vtx-low-pass-filter-12lpf | secondary | B
- Oscar Liang — measuring antenna SWR with LiteVNA | https://oscarliang.com/litevna-measure-antenna-swr/ | secondary | B

## checklist
- I can tell interference from a weak signal by LQ against RSSI
- I can convert SWR to reflected power and mismatch loss, and I know why the course keeps SWR ≤ 1.5
- I never power a VTX or a transmitter module without an antenna
- The frequency plan of my aircraft lists every transmitter and receiver with its band
- I have checked harmonics and 3rd-order intermodulation of the onboard transmitters against GNSS, control and video
- I have compared LQ, RSSI and GNSS with each onboard transmitter off and on
- My ExpressLRS packet rate, RSSI warning and Dynamic Power, and my VTX power and channel, are chosen for the link I fly, not for the maximum
