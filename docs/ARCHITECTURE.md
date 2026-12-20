# How Sunn works

Sunn tells a delivery rider when the cold has slowed their hands, compared with their own warm hands.
If they need a warm-up break, the customer is told politely and the store manager gets a suggestion.

**Status:** everything below is built and tested on a laptop. It has not been deployed to AWS yet.

## The whole story, in order

1. **It starts with a QR code at the delivery store.** It opens a web page with the store and order
   number. No app, no login.
2. **The page comes from AWS.** API Gateway gives the secure address a phone camera needs, and Lambda
   serves the page.
3. **The first time, the rider measures their warm hands.** Three 6-second fist rounds and five taps.
   Sunn uses the two rounds that agree best, so uneven rounds never block the rider. This stays on the phone.
4. **Later, while waiting, the rider checks again.** They can first say whether they have
   gloves. Hand-tracking AI runs inside the phone and this video is never sent. If the first round is slow,
   a second one confirms it.
5. **The phone compares the two with fixed rules.** 10% slower is "slower", 20% is "much slower". It
   never says "safe to ride".
6. **The phone sends AWS a small anonymous note.** Store, result, and a random number that changes daily.
7. **Gloves are optional.** The rider taps Yes or No, or sends one photo. Amazon Bedrock looks for a glove
   and the photo is not saved.
8. **If the hands are slow, three people are told automatically.** The rider: rest and warm up. The store
   manager: the result and order number. The customer: a short delay. The rider's home screen says this
   will happen before they start.
9. **The customer's screen changes.** "Please cooperate. About 10 minutes late. Your delivery partner is
   taking a short warm-up break because of the cold." It suggests offering warm water or tea, not
   lowering the rating, and leaving a kind review. It never shows the rider's measurements.
10. **AWS Step Functions waits 10 minutes.** If the rider checks again and is fine, the customer sees
    "On the way again".
11. **If the break does not help,** or nobody rechecks, the manager is asked again with a new suggestion.
12. **Sunn suggests, the manager decides.**

| Situation | Suggestion |
|---|---|
| No gloves | Give gloves or something warm |
| Wearing gloves and still very numb | Give the order to another rider |
| Still slow after the break | Give the order to another rider |
| No second check | Talk to the rider first |
| Gloves not known | 10 more minutes indoors |

13. **The decision reaches everyone.** The customer's message and the rider's screen both update.
14. **The manager also sees store totals,** but only after 5 different phones have checked.

## Picture

```mermaid
flowchart TD
  A[Rider scans store QR] --> B[Page from API Gateway + Lambda]
  B --> C[Hand check on the phone<br/>video stays here]
  C --> D{Slower than own warm hands?}
  D -->|yes| E[Lambda saves the break<br/>in DynamoDB]
  G[Optional glove photo<br/>Bedrock, not saved] --> E
  E --> F[Customer: 10 minutes late]
  E --> H[Step Functions waits 10 minutes]
  H --> I{Hands normal again?}
  I -->|yes| J[Customer: on the way]
  I -->|no, or no check| K[Manager: suggestion]
  E --> K
  K -->|manager decides| F
```

## Changes from the first plan

- The page is served by Lambda instead of S3 and CloudFront: fewer parts to set up.
- Messages go out automatically instead of after a tap. `/demo` shows all three screens side by side.
- The AI voice agent (Strands, Polly) is not built. The phone's own voice reads the result.

## Delivery partners

Sunn is **not** connected to Zomato or any other company. The customer page is our own demo. A partner
could connect by opening Sunn with its order number and reading `GET /api/order?order=...`.

## Known limits

- Sunn measures slow hands. It cannot tell whether cold, tiredness or low effort caused it.
- Automatic sharing means a rider cannot hide a slow result. Real use needs riders' agreement.
- A manager could pressure a rider. "Continue" says "if the rider agrees", but software cannot enforce it.
- Anyone with an order number can read its delay message, so a partner must use hard-to-guess numbers.
- All managers share one code. Real use needs separate logins.
