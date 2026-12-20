# Sunn (सुन्न)

*The hands that bring your dinner can't feel the brake.*

## 11 PM, last order

Think about the person who brought your food on the coldest night this week.

He has been out since six. No gloves, because nobody gave him any and a good pair costs money he would
rather send home. He waits outside the store, hands under his arms, and the phone buzzes: one more order,
4 km away. He can't feel his fingertips. He takes it anyway, because a late order is a bad rating.

A dog runs out. He squeezes the brake. His hand does what he asks, just a little late.

He never knew his hands had slowed down. That is the cruel part of numbness: you can't feel it.

*This rider is not one real person. We wrote him from what riders have told reporters and from what the
science says about cold hands.*

## What we found out

- The Institute of Aerospace Medicine put 30 men in a cold room. After 40 minutes at 6 °C, finger skill
  dropped 25%, grip 16% and fist speed 18%.
  ([study](https://indjaerospacemed.com/?view-pdf=1&embedded=true&article=ffa96816d2facf5a75d7f90b0ec51ecdaZpUCsJINr0%3D))
- About 10 minutes after leaving the cold, most of it came back. So a short break really helps.
- Riders told Decode that gloves and safety gear are rare.
  ([report](https://www.decodeinternet.in/decode/delhis-toxic-air-gig-workers-quit-zomato-swiggy-27551))
- At 40 km/h, every 0.1 second of delay is 1.1 metres travelled before braking starts.

We did not find data that directly links numb hands to rider crashes in India, so we don't claim it.

## What Sunn does

Ten minutes of warmth fixes the hands. What stops a rider from taking it is the customer waiting and the
store watching. So Sunn handles both.

1. The rider opens Sunn while waiting and opens and closes a fist for 6 seconds.
2. The phone compares it with that rider's own warm hands.
3. If the hands are slow, three people are told at once:
   - **Rider:** don't ride yet, warm up for 10 minutes.
   - **Store manager:** here is the result, here is a suggestion, you decide.
   - **Customer:** please cooperate, about 10 minutes late because of the cold. If you can, offer a cup of
     warm water or tea.
4. After the break, the rider checks again.

## Under the hood

**On the phone.** MediaPipe finds 21 points on the hand in every camera frame. We divide the
fingertip-to-wrist distance by palm length, so it doesn't matter how far the hand is from the camera. That
gives a wave: high when open, low when closed. We time the gaps between closings instead of counting
fists, because one missed fist would otherwise look like a slow hand.

**What went wrong.** Our first version kept refusing a real person because their warm rounds were "too
different". We simulated it: people who vary 7 to 10% between rounds got blocked 29 to 54% of the time. Now
we use the two closest rounds, and a slow result needs a second slow round before anyone is told.

**On AWS.**

| Service | Why we need it |
|---|---|
| API Gateway | A secure address. Phones refuse to open the camera without one |
| Lambda | Serves the pages and runs the rules. No server to look after |
| DynamoDB | Remembers breaks and decisions, deletes them after 30 days |
| Step Functions | Waits 10 minutes without a running server, then follows up |
| Bedrock (Nova Lite) | Looks at one optional photo to see if there are gloves |

AI sees the hand. Fixed rules decide the result. A person decides what happens to the order.

## Promises we kept

- The hand-test video never leaves the phone.
- The customer never sees the rider's result.
- Sunn never says "safe to ride".

## What is not finished

- The 10% and 20% limits come from the lab study. They have not been tested on working riders.
- Sunn sees slow hands. It can't tell if cold or tiredness caused it.
- It needs decent light.
- It is not connected to Zomato or any other company. Our customer screen is a demo.

Next we would sit outside one store on a cold night with ten riders and find out where we are wrong.

Tools: MediaPipe, AWS SAM, and Claude Code as our AI coding tool.
