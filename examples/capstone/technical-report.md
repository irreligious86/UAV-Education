# Technical report — project-01

Three to six pages. The test of this document: somebody who has never seen the vehicle repeats the build and the
checks from it and gets the same numbers. Keep the headings; delete the guidance in italics.

## 1. What this is and what it is for

*One paragraph: the vehicle, the mission, who it is for. The mission in numbers goes in section 2, not here.*

## 2. Statement of work and requirements

*The mission in numbers (payload, endurance, range, conditions, reserve) and a link to `requirements.csv`. State
the three or four requirements that shaped the design; the rest stay in the table.*

## 3. Architecture

*The block diagram with the interfaces, and the decision log: for each decision, what was chosen, against what, and
what it cost in mass, power, latency or failures. Three to five decisions, not every screw.*

## 4. Calculation

*Thrust and energy: the script, its input, its output. Then the same numbers measured — on the bench or from a log —
and the difference as a number with its reason. A calculation nobody checked against reality is a hypothesis.*

## 5. Power and wiring

*The load map, the budget (`power-budget.csv`), the measured sag, the wiring table (`wiring.csv`). Name the fuse,
the connector, and what happens when each fails.*

## 6. Assembly and setup

*What departed from the schematic during the build and why. The configuration: firmware version, date, the file,
and how it was restored on a blank board.*

## 7. Tests

*A table of the protocols: test id, stage, requirement, verdict, link to the protocol file. One line per test.*

## 8. Compliance

*The compliance matrix (`requirements.csv` with its verdicts), then a paragraph on every «not met» and every
«not proven»: the reason, the risk it leaves, and the test that would close it.*

## 9. Safety statement

*What was checked without propellers or in SITL before the first flight, what the first flight was limited to, and
what is still not allowed.*

## 10. What is left

*Open requirements, known faults, the next three things to do. A report with nothing left open is usually a report
that stopped looking.*
