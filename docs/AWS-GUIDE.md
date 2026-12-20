# Our AWS guide, for first-timers

## The five services in plain words

- **API Gateway** is the front door. It gives Sunn its web address.
- **Lambda** is the worker. Our code wakes up for each request, answers, and goes back to sleep.
- **DynamoDB** is the notebook where breaks and decisions are written.
- **Step Functions** is the alarm clock. It waits 10 minutes, then calls Lambda.
- **Bedrock** is the AI that looks at the optional glove photo.

`template.yaml` lists all of them. AWS reads that file and builds everything, so nothing is set up by hand.

## Deploy it

1. Sign in to the AWS console and choose the region **Mumbai (ap-south-1)**.
2. Open **CloudShell** (the `>_` icon). It is a terminal that is already signed in, so no keys are needed.
3. Paste this as one line:

```text
git clone https://github.com/7upcharge/sunn.git && cd sunn && MK=sunn-store-$RANDOM$RANDOM && sam deploy --stack-name sunn --region ap-south-1 --resolve-s3 --capabilities CAPABILITY_IAM CAPABILITY_AUTO_EXPAND --no-confirm-changeset --parameter-overrides ManagerKey=$MK && echo "MANAGER CODE: $MK"
```

4. At the end it prints the site address and the manager code. Add `demo` to the address for the full demo.

## What to show a judge

| Open in the console | Say |
|---|---|
| CloudFormation, stack `sunn` | "One file created all of this." |
| Step Functions, `sunn-break` | "This rider's 10-minute break is running right now." |
| DynamoDB, Explore items | "No name, phone number or video is stored." |

## Questions a judge may ask

- **Why no server?** Riders check in bursts. Lambda costs almost nothing when nobody is using it.
- **Why Step Functions and not a timer in the code?** Lambda can run for 15 minutes at most and would be
  paid for while waiting. Step Functions waits for free between steps.
- **What if the AI is wrong about gloves?** The rider can change it, and it only affects the suggestion.
- **What if AWS is down?** The rider still gets the result on the phone.

## Risks

- The pages are public on purpose. The manager page needs the code; anyone with the code can decide.
- A public site can be called by strangers. Requests are limited to 20 a second, but set a budget alert.
- Bedrock may refuse on a new account. Then the rider taps Yes or No instead.
- The first visit downloads about 11 MB for hand tracking. Open the page once before filming.

## Remove it later, so it can't cost anything

```text
sam delete --stack-name sunn --region ap-south-1
```
