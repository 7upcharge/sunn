# Deep check, 20 December 2026

Scope: every file in the project, the counting maths, and the full flow in a real browser.
All tests below ran on a laptop. One person has used it with a real hand; the warm rounds were measured but
no warm-versus-cold result has been recorded. **No phone has been tested yet.**

## Faults found and fixed

| Fault | What could have happened | Now |
|---|---|---|
| Missed fists counted as slowness | False slowdown: up to 32% off when 1 in 10 fists was missed | Right answer or no answer |
| A 2-second pause counted as slowness | 21% false slowdown | Refused: "the rhythm broke" |
| Very fast fists on a slow camera | Up to 48% wrong | Refused |
| No way out of the camera screen | Rider stuck if the hand was not seen | Back button; the camera switches off |
| Page used speech without checking for it | Page would break on phones without it | Works without speech |
| Damaged saved baseline | Showed "no clear slowdown" from bad data | Asks for a new baseline |
| Much faster than "warm" baseline | Looked normal | The baseline moves up by itself |
| "Your rounds were too different" (found by a real user) | People who vary 7-10% were blocked 29-54% of the time in simulation | Never blocks: uses the two closest rounds, and confirms a slow result with a second round |
| No camera access on insecure pages | Wrong error message | Clear camera message |
| Local test server | One bad address crashed it | Returns an error and keeps running |

## Test results

- 29 automated tests pass.
- Full flow: hands slowed by 21% were reported as 21%.
- Real hand photos played through a fake camera:

| Condition | Result |
|---|---|
| 1.25, 2 and 3.75 fists a second | Within 0.3% |
| Processor slowed to a quarter speed | Within 0.1% |
| Slight blur; hand at 65% size | Within 0.1% |
| Dim (25% brightness) | Refused: hand lost |
| Heavy blur, near darkness, hand at 40% size | Refused |

Refusing is the intended behaviour: it gave no wrong score in any of these.

## Still open

1. **Real hands.** Photos switch instantly; a real fast fist blurs. This is the biggest risk.
2. **Dim light.** Riders work at night, so they will need a lit spot.
3. **First load.** It took 63 seconds on this connection, then 0.2 seconds on the next visit.
4. **Limits of 10% and 20%.** Starting guesses based on a cold-room study, not tested on riders.
5. **Same hand.** The page asks for the same hand each time but cannot enforce it.
6. **Effort.** A rider can slow down on purpose or through tiredness. Sunn measures slowness, not its cause.
7. **Outside files.** Hand tracking loads from jsDelivr and Google. Moving it to our own AWS site removes
   that dependency.
8. **AWS.** The template passes cfn-lint and the Lambda code ran against stand-in services. Neither has run on real AWS.
