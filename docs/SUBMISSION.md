# Submission pack

Fill in every [bracket]. Remove any sentence that is not true when you submit.

## Writeup

**Sunn (सुन्न): a numb-hands check for delivery riders**

**Problem.** On winter nights, riders wait and ride in the cold, often without gloves. Cold hands lose
speed and grip, and those hands work the brake. In an Indian Air Force institute study, 40 minutes at
6 °C cut finger dexterity by 25%. Riders cannot easily feel how much they have slowed, and stopping to
warm up can cost them a rating.

**What we built.** A rider scans a QR code and opens and closes a fist for 6 seconds. AI on the phone
tracks the hand and compares it with the rider's own warm hands. If they are slow, Sunn tells three people
at once: the rider to rest and warm up, the store manager with a suggestion, and the customer that the
order will be about 10 minutes late. The manager decides what happens next.

**Where AWS fits.** API Gateway and Lambda run the site, DynamoDB stores breaks, Step Functions runs the
10-minute follow-up, and Amazon Bedrock reads an optional glove photo.

**What we are careful about.** Hand video never leaves the phone. The customer never sees measurements.
Doubtful rounds are refused, not scored. Sunn never says riding is safe.

**Testing.** 29 automated tests. [On my own hand: warm __, after cooling __, after warming __.]

**Limits.** The 10% and 20% levels are starting points, not tested on riders. It needs good light. It is
not connected to any delivery company.

AI tool used: Claude Code.

## Demo video, about 2 minutes 30 seconds

| Time | Show | Say |
|---|---|---|
| 0:00 | You, cold hands, night | "It's 11 PM. A delivery rider has been in the cold for hours. Their hands are slower, and those hands work the brake." |
| 0:15 | The study's numbers on screen | "In an Indian study, 40 minutes at 6 degrees cut finger skill by 25%." |
| 0:27 | Warm baseline, one round | "First, Sunn learns my warm hands. The video stays on my phone." |
| 0:45 | Cool your hand in water | "Now I cool my hand." |
| 0:52 | The check and the real result | "Same test. [Read the real number.]" |
| 1:12 | All three screens changing together | "My hands are slow, so three people are told at once." |
| 1:22 | Customer screen | "The customer sees a polite 10-minute delay, not my health data." |
| 1:34 | Manager screen, choose an option | "The manager gets a suggestion. A person decides, and everyone sees it." |
| 1:55 | AWS console: Step Functions run, DynamoDB table, live address | "It runs on API Gateway, Lambda and DynamoDB. Step Functions waits 10 minutes and follows up. Bedrock can read a glove photo." |
| 2:15 | Warm hand again, new result | "After warming up: [read the real number]." |
| 2:25 | The page | "Sunn. Because numb hands can't feel that they are slow." |

Film the `/demo` page: it shows all three screens at once. Press **New order** before each take. Use
**Check again now** instead of waiting 10 minutes, and say so in the video.

Show only real results. Judges ignore anything the video does not show, and the video must show AWS.

## Before you press submit

- [ ] Public repository opens in a signed-out browser
- [ ] Video is on YouTube, public or unlisted, under 3 minutes
- [ ] Video shows AWS
- [ ] Student status verified on AWS Builder Center
- [ ] Writeup lists the AI tool used
